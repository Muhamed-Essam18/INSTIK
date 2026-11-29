import { describe, expect, it } from "vitest";
import { localDay, splitByLocalDay } from "@/lib/hours/days";
import { buildRhythm } from "@/lib/hours/rhythm";

// Watch time is stored per local day (splitByLocalDay), then read per day into minutes. These tests follow a session from its start instant to the
// minutes the calendar shows, in several time zones.

const at = (iso: string) => Date.parse(iso);

/** Store a session the way the counter does, then read minutes per day through the rhythm. */
function minutesAfter(startIso: string, seconds: number, timeZone: string, nowIso: string) {
  const start = at(startIso);
  const secondsByDay: Record<string, number> = {};
  for (const part of splitByLocalDay(start, seconds, timeZone)) secondsByDay[part.day] = (secondsByDay[part.day] ?? 0) + part.seconds;
  const today = localDay(at(nowIso), timeZone);
  const r = buildRhythm({ today, secondsByDay, addedMinutesByDay: {} });
  const days = r.columns.flatMap((c) => c.days).filter((d) => d.minutes > 0);
  return { today, days: Object.fromEntries(days.map((d) => [d.day, d.minutes])) };
}

describe("minutes per day across local midnight", () => {
  it("splits a 30 minute session at UTC midnight", () => {
    const { days } = minutesAfter("2026-11-10T23:50:00Z", 30 * 60, "UTC", "2026-11-11T12:00:00Z");
    expect(days).toEqual({ "2026-11-10": 10, "2026-11-11": 20 });
  });

  it("splits at Cairo's midnight, not UTC's", () => {
    // Cairo is UTC+2 in November: 21:50Z is 23:50 local, midnight is 22:00Z.
    const { days } = minutesAfter("2026-11-10T21:50:00Z", 30 * 60, "Africa/Cairo", "2026-11-11T12:00:00Z");
    expect(days).toEqual({ "2026-11-10": 10, "2026-11-11": 20 });
  });

  it("keeps a session that is after UTC midnight but before local midnight on the same local day", () => {
    // New York is UTC-5: 02:00Z on the 11th is 21:00 on the 10th.
    const { days } = minutesAfter("2026-11-11T02:00:00Z", 30 * 60, "America/New_York", "2026-11-11T12:00:00Z");
    expect(days).toEqual({ "2026-11-10": 30 });
  });

  it("handles a half-hour zone (Kolkata, UTC+5:30)", () => {
    // Local midnight is 18:30Z.
    const { days } = minutesAfter("2026-11-10T18:20:00Z", 30 * 60, "Asia/Kolkata", "2026-11-11T12:00:00Z");
    expect(days).toEqual({ "2026-11-10": 10, "2026-11-11": 20 });
  });

  it("handles a 45 minute zone (Kathmandu, UTC+5:45)", () => {
    // Local midnight is 18:15Z.
    const { days } = minutesAfter("2026-11-10T18:00:00Z", 30 * 60, "Asia/Kathmandu", "2026-11-11T12:00:00Z");
    expect(days).toEqual({ "2026-11-10": 15, "2026-11-11": 15 });
  });

  it("splits correctly across a daylight saving change (New York, 2026-11-01, a 25 hour day)", () => {
    // Local midnight on the 2nd is 05:00Z (UTC-5 after the change). Start 23:40 local on the 1st = 04:40Z.
    const { days } = minutesAfter("2026-11-02T04:40:00Z", 30 * 60, "America/New_York", "2026-11-02T18:00:00Z");
    expect(days).toEqual({ "2026-11-01": 20, "2026-11-02": 10 });
  });

  it("always adds up to the session length", () => {
    for (const tz of ["UTC", "Africa/Cairo", "Asia/Kolkata", "Asia/Kathmandu", "Pacific/Auckland", "America/Los_Angeles"]) {
      const { days } = minutesAfter("2026-11-10T21:47:00Z", 90 * 60, tz, "2026-11-12T12:00:00Z");
      expect(Object.values(days).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(88); // whole minutes rounded down per day
      expect(Object.values(days).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(90);
    }
  });

  it("puts a day on the learner's today, which can already be tomorrow in UTC terms", () => {
    const { today, days } = minutesAfter("2026-11-11T11:30:00Z", 20 * 60, "Pacific/Auckland", "2026-11-11T23:30:00Z");
    expect(today).toBe("2026-11-12");
    expect(days).toEqual({ "2026-11-12": 20 });
  });
});
