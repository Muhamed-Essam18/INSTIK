import { describe, expect, it } from "vitest";
import { accessOf, freeSet, type FreeSetVideo } from "@/lib/access/free-set";
import { canWatch } from "@/lib/billing/access";
import { totalSeconds } from "@/lib/hours/totals";

// A video that was free when watched can become locked later (the owner reorders its stage). The learner keeps every hour and their
// place: hours come only from their own watch rows, and access never enters the sum.

const v = (id: string, order: number): FreeSetVideo => ({ id, languageCode: "arz", level: 1, levelOrder: order, live: true });

describe("a watched video that becomes locked", () => {
  const rows = [{ videoSlug: "a", seconds: 1800 }, { videoSlug: "b", seconds: 600 }];
  const watched = rows.reduce((n, r) => n + r.seconds, 0);

  it("keeps the hours: the total is the same before and after the reorder", () => {
    const before = freeSet([v("a", 0), v("b", 1), v("c", 2), v("d", 3)]);
    const after = freeSet([v("d", 0), v("c", 1), v("b", 2), v("a", 3)]);
    expect(accessOf(before, "a")).toBe("free");
    expect(accessOf(after, "a")).toBe("full");
    expect(totalSeconds(watched, 0)).toBe(2400);
  });

  it("locks playback for a free learner but never for one with Full access", () => {
    expect(canWatch({ access: "full" }, null, new Date())).toBe(false);
    expect(canWatch({ access: "full" }, null, new Date(), true)).toBe(true);
    expect(canWatch({ access: "free" }, null, new Date())).toBe(true);
  });
});
