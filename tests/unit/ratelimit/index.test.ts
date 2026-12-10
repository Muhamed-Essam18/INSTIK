import { describe, expect, it, vi } from "vitest";
import { createRateLimiter, type RateStore } from "@/lib/ratelimit/limiter";

function memoryStore(): RateStore & { hits: { key: string; action: string; at: Date }[] } {
  const hits: { key: string; action: string; at: Date }[] = [];
  return {
    hits,
    async window(key, action, since) {
      const mine = hits.filter((h) => h.key === key && h.action === action && h.at >= since).sort((a, b) => +a.at - +b.at);
      return { count: mine.length, oldest: mine[0]?.at ?? null };
    },
    async record(key, action) { hits.push({ key, action, at: new Date("2026-12-09T10:00:00Z") }); },
    async prune() {},
  };
}
const now = () => new Date("2026-12-09T10:00:10Z");

describe("rate limiter", () => {
  it("allows the limit, then refuses the burst", async () => {
    const check = createRateLimiter(memoryStore(), now);
    let refused = 0;
    for (let i = 0; i < 30; i++) if (!(await check("export", "user:a")).ok) refused++;
    expect(refused).toBe(25); // limit is 5
  });
  it("counts each key on its own", async () => {
    const check = createRateLimiter(memoryStore(), now);
    for (let i = 0; i < 5; i++) await check("export", "user:a");
    expect((await check("export", "user:b")).ok).toBe(true);
  });
  it("fails open when the store is down", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const broken: RateStore = { window: async () => { throw new Error("db down"); }, record: async () => {}, prune: async () => {} };
    expect((await createRateLimiter(broken, now)("signin", "visitor:x")).ok).toBe(true);
    expect(String(spy.mock.calls[0][0])).toContain("ratelimit-store-down");
    spy.mockRestore();
  });
});
