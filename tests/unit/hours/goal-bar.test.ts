import { describe, expect, it } from "vitest";
import { goalForDay, goalProgress } from "@/lib/hours/goal-bar";

describe("goalProgress", () => {
  it("starts at nothing", () => {
    expect(goalProgress({ seconds: 0, minutesPerDay: 20 })).toEqual({
      minutes: 0,
      goal: 20,
      fraction: 0,
      done: false,
      text: "0 of 20 min",
      speech: "0 of 20 minutes",
    });
  });

  it("shows whole minutes and an exact fill", () => {
    const p = goalProgress({ seconds: 12 * 60 + 30, minutesPerDay: 20 });
    expect(p.text).toBe("12 of 20 min");
    expect(p.speech).toBe("12 of 20 minutes");
    expect(p.minutes).toBe(12);
    expect(p.fraction).toBeCloseTo(750 / 1200);
    expect(p.done).toBe(false);
  });

  it("is 60% for 12 of 20", () => {
    expect(goalProgress({ seconds: 720, minutesPerDay: 20 }).fraction).toBeCloseTo(0.6);
  });

  it("is done exactly at the goal, calmly", () => {
    const p = goalProgress({ seconds: 1200, minutesPerDay: 20 });
    expect(p).toMatchObject({ minutes: 20, fraction: 1, done: true, text: "20 of 20 min · done for today", speech: "20 of 20 minutes, done for today" });
  });

  it("is not done one second before the goal", () => {
    const p = goalProgress({ seconds: 1199, minutesPerDay: 20 });
    expect(p.done).toBe(false);
    expect(p.text).toBe("19 of 20 min");
  });

  it("stays full and never shows more than the goal when watching goes past it", () => {
    const p = goalProgress({ seconds: 25 * 60, minutesPerDay: 20 });
    expect(p.text).toBe("20 of 20 min · done for today");
    expect(p.minutes).toBe(20);
    expect(p.fraction).toBe(1);
    expect(p.text).not.toMatch(/25/);
  });

  it("shows 0 minutes but a small fill under a minute", () => {
    const p = goalProgress({ seconds: 45, minutesPerDay: 20 });
    expect(p.minutes).toBe(0);
    expect(p.text).toBe("0 of 20 min");
    expect(p.fraction).toBeGreaterThan(0);
  });

  it("uses the default goal when the goal is missing or not positive", () => {
    for (const minutesPerDay of [undefined, null, 0, -5, NaN]) expect(goalProgress({ seconds: 60, minutesPerDay }).goal).toBe(20);
  });

  it("treats negative or non-finite seconds as zero", () => {
    for (const seconds of [-10, NaN, Infinity * -1]) expect(goalProgress({ seconds, minutesPerDay: 20 }).fraction).toBe(0);
  });

  it("follows other goals", () => {
    expect(goalProgress({ seconds: 600, minutesPerDay: 30 }).text).toBe("10 of 30 min");
    expect(goalProgress({ seconds: 300, minutesPerDay: 5 }).text).toBe("5 of 5 min · done for today");
  });
});

describe("goalForDay", () => {
  it("reads today's value", () => {
    expect(goalForDay({ day: "2026-11-27", seconds: 900 }, "2026-11-27")).toBe(900);
  });
  it("reads yesterday's value as zero (the reset at local midnight)", () => {
    expect(goalForDay({ day: "2026-11-26", seconds: 900 }, "2026-11-27")).toBe(0);
  });
  it("reads nothing as zero", () => {
    expect(goalForDay(undefined, "2026-11-27")).toBe(0);
  });
});
