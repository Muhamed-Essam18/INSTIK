import { describe, expect, it } from "vitest";
import { evaluateWindow, limits } from "@/lib/ratelimit/rules";

const now = new Date("2026-12-09T10:00:00Z");
const at = (s: number) => new Date(now.getTime() - s * 1000);

describe("evaluateWindow", () => {
  it("allows up to the limit and refuses the next hit", () => {
    expect(evaluateWindow({ countInWindow: 9, limit: 10, windowSeconds: 600, oldestHitAt: at(100), now })).toEqual({ ok: true });
    const r = evaluateWindow({ countInWindow: 10, limit: 10, windowSeconds: 600, oldestHitAt: at(100), now });
    expect(r.ok).toBe(false);
  });
  it("tells when the oldest hit slides out of the window", () => {
    const r = evaluateWindow({ countInWindow: 10, limit: 10, windowSeconds: 600, oldestHitAt: at(100), now });
    expect(r).toEqual({ ok: false, code: "too-many", retryAfterSeconds: 500 });
  });
  it("never asks for less than one second", () => {
    const r = evaluateWindow({ countInWindow: 10, limit: 10, windowSeconds: 600, oldestHitAt: at(600), now });
    expect(r).toMatchObject({ ok: false, retryAfterSeconds: 1 });
  });
  it("lets a hit through again after the window slides", () => {
    expect(evaluateWindow({ countInWindow: 9, limit: 10, windowSeconds: 600, oldestHitAt: at(599), now }).ok).toBe(true);
  });
  it("has a limit for every limited endpoint", () => {
    expect(Object.keys(limits).sort()).toEqual(["billing-portal", "billing-return", "billing-start", "earnings-refresh", "export", "signin"]);
  });
});
