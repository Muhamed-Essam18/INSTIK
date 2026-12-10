// Rate limit rules (spec 017). Pure: the store counts, this decides.

export type RateAction = "signin" | "billing-start" | "billing-portal" | "billing-return" | "earnings-refresh" | "export";

export const limits: Record<RateAction, { limit: number; windowSeconds: number }> = {
  signin: { limit: 10, windowSeconds: 10 * 60 },
  "billing-start": { limit: 10, windowSeconds: 60 * 60 },
  "billing-portal": { limit: 10, windowSeconds: 60 * 60 },
  "billing-return": { limit: 20, windowSeconds: 10 * 60 },
  "earnings-refresh": { limit: 10, windowSeconds: 10 * 60 },
  export: { limit: 5, windowSeconds: 60 * 60 },
};

export type WindowResult = { ok: true } | { ok: false; code: "too-many"; retryAfterSeconds: number };

/**
 * `countInWindow` is the number of recorded hits inside the last `windowSeconds`; `oldestHitAt` is the oldest of them.
 * Once `limit` hits are in the window the next one is refused until the oldest slides out.
 */
export function evaluateWindow(input: {
  countInWindow: number;
  limit: number;
  windowSeconds: number;
  oldestHitAt: Date | null;
  now: Date;
}): WindowResult {
  if (input.countInWindow < input.limit) return { ok: true };
  const oldest = input.oldestHitAt ?? input.now;
  const frees = oldest.getTime() + input.windowSeconds * 1000;
  const retryAfterSeconds = Math.max(1, Math.ceil((frees - input.now.getTime()) / 1000));
  return { ok: false, code: "too-many", retryAfterSeconds };
}
