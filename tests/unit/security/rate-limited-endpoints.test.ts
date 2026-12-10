import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRateLimiter, type RateStore } from "@/lib/ratelimit/limiter";
import { limits, type RateAction } from "@/lib/ratelimit/rules";

// FR-014: sign-in, magic link, checkout start, return, portal, earnings refresh and export are rate limited. Two checks: each real
// endpoint's source calls the limiter with its own action, and a 30-request burst on each action is cut off at that action's limit.

const wiring: Array<[RateAction, string]> = [
  ["signin", "src/lib/auth/actions.ts"],
  ["billing-start", "src/app/billing/start/route.ts"],
  ["billing-portal", "src/app/billing/portal/route.ts"],
  ["billing-return", "src/app/billing/return/route.ts"],
  ["earnings-refresh", "src/lib/earnings/actions.ts"],
  ["export", "src/app/api/privacy/export/route.ts"],
];

describe("the limiter is wired to the real endpoints", () => {
  it.each(wiring)("%s is checked in %s", (action, file) => {
    expect(readFileSync(file, "utf8")).toContain(`checkAndRecord("${action}"`);
  });

  it("covers the sign-in action twice: the magic link and the Google entry", () => {
    const source = readFileSync("src/lib/auth/actions.ts", "utf8");
    expect(source.match(/checkAndRecord\("signin"/g)).toHaveLength(2);
  });

  it("the export route answers 429 with Retry-After", () => {
    const source = readFileSync("src/app/api/privacy/export/route.ts", "utf8");
    expect(source).toContain("429");
    expect(source).toContain("Retry-After");
  });
});

function store(): RateStore {
  const hits: { key: string; action: string; at: number }[] = [];
  const now = Date.parse("2026-12-09T10:00:00Z");
  return {
    async window(key, action, since) {
      const mine = hits.filter((h) => h.key === key && h.action === action && h.at >= since.getTime()).sort((a, b) => a.at - b.at);
      return { count: mine.length, oldest: mine[0] ? new Date(mine[0].at) : null };
    },
    async record(key, action) { hits.push({ key, action, at: now }); },
    async prune() {},
  };
}

describe("a 30-request burst", () => {
  it.each(Object.keys(limits) as RateAction[])("on %s is cut off after its limit, with a wait time", async (action) => {
    const check = createRateLimiter(store(), () => new Date("2026-12-09T10:00:05Z"));
    let allowed = 0;
    let last: unknown;
    for (let i = 0; i < 30; i++) {
      const r = await check(action, "user:a");
      if (r.ok) allowed++;
      else last = r;
    }
    expect(allowed).toBe(limits[action].limit);
    expect(last).toMatchObject({ ok: false, code: "too-many" });
    expect((last as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(0);
  });
});
