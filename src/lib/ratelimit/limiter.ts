import { safeLog } from "@/lib/log";
import { evaluateWindow, limits, type RateAction, type WindowResult } from "./rules";

export type RateStore = {
  /** Hits for this key and action since `since`: how many, and the oldest. */
  window(key: string, action: RateAction, since: Date): Promise<{ count: number; oldest: Date | null }>;
  record(key: string, action: RateAction): Promise<void>;
  /** Removes hits older than `before` (lazy clean-up). */
  prune(before: Date): Promise<void>;
};

const DAY = 24 * 60 * 60 * 1000;

/** The limiter. If the store fails it lets the request through (fail open) and logs that, so a database blip never locks everyone out. */
export function createRateLimiter(store: RateStore, now: () => Date = () => new Date()) {
  return async function checkAndRecord(action: RateAction, key: string): Promise<WindowResult> {
    const { limit, windowSeconds } = limits[action];
    try {
      const t = now();
      const { count, oldest } = await store.window(key, action, new Date(t.getTime() - windowSeconds * 1000));
      const result = evaluateWindow({ countInWindow: count, limit, windowSeconds, oldestHitAt: oldest, now: t });
      if (!result.ok) return result;
      await store.record(key, action);
      await store.prune(new Date(t.getTime() - DAY));
      return result;
    } catch {
      safeLog("ratelimit-store-down", { kind: action });
      return { ok: true };
    }
  };
}
