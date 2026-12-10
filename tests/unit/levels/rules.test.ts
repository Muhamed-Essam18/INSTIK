import { describe, expect, it } from "vitest";
import { advanceLevel, hoursToNext, levelForHours, levelProgress, levelStates, validateThresholds } from "@/lib/levels/rules";

const T = [0, 40, 120, 240, 480, 800, 1200];

describe("validateThresholds", () => {
  it("accepts the Egyptian Arabic table", () => expect(validateThresholds(T)).toEqual({ ok: true, thresholds: T }));
  it("needs seven values", () => expect(validateThresholds([0, 40])).toEqual({ ok: false, problem: "count" }));
  it("needs whole numbers", () => expect(validateThresholds([0, 40, 120, 240, 480, 800, 1200.5])).toMatchObject({ problem: "not-integer" }));
  it("refuses negatives", () => expect(validateThresholds([-1, 40, 120, 240, 480, 800, 1200])).toMatchObject({ problem: "negative" }));
  it("needs L1 to be 0", () => expect(validateThresholds([1, 40, 120, 240, 480, 800, 1200])).toMatchObject({ problem: "first-not-zero" }));
  it("needs strictly increasing hours", () => {
    expect(validateThresholds([0, 40, 40, 240, 480, 800, 1200])).toMatchObject({ problem: "not-increasing" });
    expect(validateThresholds([0, 40, 30, 240, 480, 800, 1200])).toMatchObject({ problem: "not-increasing" });
  });
});

describe("levelForHours", () => {
  it("changes level exactly at each threshold", () => {
    expect(levelForHours(39.99, T)).toBe(1);
    expect(levelForHours(40, T)).toBe(2);
    expect(levelForHours(119, T)).toBe(2);
    expect(levelForHours(120, T)).toBe(3);
    expect(levelForHours(1200, T)).toBe(7);
    expect(levelForHours(5000, T)).toBe(7);
    expect(levelForHours(0, T)).toBe(1);
  });
});

describe("advanceLevel", () => {
  it("only moves forward", () => {
    expect(advanceLevel(3, 10, T)).toBe(3);
    expect(advanceLevel(1, 130, T)).toBe(3);
    expect(advanceLevel(3, 130, T)).toBe(3);
  });
});

describe("levelProgress and hoursToNext", () => {
  it("measures from the level's own threshold to the next", () => {
    expect(levelProgress(2, 80, T)).toBe(0.5);
    expect(levelProgress(2, 10, T)).toBe(0);
    expect(levelProgress(2, 500, T)).toBe(1);
    expect(levelProgress(7, 1300, T)).toBe(1);
  });
  it("rounds hours to go up, never negative, null on the last level", () => {
    expect(hoursToNext(1, 38.2, T)).toBe(2);
    expect(hoursToNext(1, 40, T)).toBeNull();
    expect(hoursToNext(7, 1300, T)).toBeNull();
  });
});

describe("levelStates", () => {
  it("marks done, here, next and later", () => {
    expect(levelStates(3).map((s) => s.state)).toEqual(["done", "done", "here", "next", "later", "later", "later"]);
  });
});
