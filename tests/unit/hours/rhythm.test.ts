import { describe, expect, it } from "vitest";
import { addDays, localDay, mondayOf } from "@/lib/hours/days";
import {
  buildRhythm,
  DEFAULT_RANGE,
  detailText,
  formatDayLabel,
  formatDayLong,
  formatSummary,
  minutesOf,
  moveFocus,
  parseRange,
  RANGES,
  rhythmStart,
  stepOf,
  summarize,
  weekStrip,
  type RangeId,
} from "@/lib/hours/rhythm";

const today = "2026-11-11"; // a Wednesday
const build = (secondsByDay: Record<string, number> = {}, addedMinutesByDay: Record<string, number> = {}, now = today) =>
  buildRhythm({ today: now, secondsByDay, addedMinutesByDay });
const find = (r: ReturnType<typeof build>, day: string) => r.columns.flatMap((c) => c.days).find((d) => d.day === day)!;

describe("ranges", () => {
  it("has four ranges of 7, 30, 91 and 182 days, and 3 months is the default", () => {
    expect(RANGES.map((r) => [r.id, r.label, r.days])).toEqual([
      ["1w", "1 week", 7],
      ["1m", "1 month", 30],
      ["3m", "3 months", 91],
      ["6m", "6 months", 182],
    ]);
    expect(DEFAULT_RANGE).toBe("3m");
  });

  it("reads anything unknown as 3 months", () => {
    expect(parseRange("1w")).toBe("1w");
    expect(parseRange("6m")).toBe("6m");
    for (const v of [null, undefined, "", "2w", "12m", 7]) expect(parseRange(v)).toBe("3m");
  });
});

describe("minutes and steps", () => {
  it("rounds counted seconds down and adds added minutes", () => {
    expect(minutesOf(0, 0)).toBe(0);
    expect(minutesOf(119, 0)).toBe(1);
    expect(minutesOf(600, 5)).toBe(15);
    expect(minutesOf(30, 5)).toBe(5);
  });

  it("gives four steps: rest day, under 10, 10 to 19, 20 or more", () => {
    expect([0, 1, 9, 10, 19, 20, 200].map(stepOf)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });

  it("calls 9 minutes 59 seconds step 1 and 10 minutes step 2", () => {
    const r = build({ "2026-11-09": 9 * 60 + 59, "2026-11-10": 600 });
    expect(find(r, "2026-11-09")).toMatchObject({ minutes: 9, step: 1 });
    expect(find(r, "2026-11-10")).toMatchObject({ minutes: 10, step: 2 });
  });
});

describe("buildRhythm", () => {
  it("builds Monday-first columns of seven that end with the week of today, which stops at today", () => {
    const r = build();
    const last = r.columns[r.columns.length - 1];
    expect(last.days.map((d) => d.day)).toEqual(["2026-11-09", "2026-11-10", "2026-11-11"]);
    for (const c of r.columns.slice(0, -1)) expect(c.days).toHaveLength(7);
    expect(r.columns[0].days[0].day).toBe(rhythmStart(today));
    expect(r.columns.length).toBeLessThanOrEqual(27);
  });

  it("never builds a day after today", () => {
    const r = build({ "2026-11-14": 9999 });
    expect(r.columns.flatMap((c) => c.days).some((d) => d.day > today)).toBe(false);
  });

  it("calls 59 counted seconds a rest day and 60 a watched day", () => {
    const r = build({ "2026-11-09": 59, "2026-11-10": 60 });
    expect(find(r, "2026-11-09")).toMatchObject({ state: "rest", minutes: 0, step: 0 });
    expect(find(r, "2026-11-10")).toMatchObject({ state: "watched", minutes: 1, step: 1 });
  });

  it("counts any added time as a watched day of at least one minute, even with under 60 counted seconds", () => {
    const r = build({ "2026-11-03": 30 }, { "2026-11-03": 1, "2026-11-04": 25 });
    expect(find(r, "2026-11-03")).toMatchObject({ state: "watched", minutes: 1, step: 1 });
    expect(find(r, "2026-11-04")).toMatchObject({ state: "watched", minutes: 25, step: 3 });
  });

  it("puts watching and added time together on the same day", () => {
    expect(find(build({ "2026-11-10": 600 }, { "2026-11-10": 5 }), "2026-11-10").minutes).toBe(15);
  });

  it("gives every day ago and the smallest range that holds it", () => {
    const r = build();
    expect(find(r, today)).toMatchObject({ ago: 0, from: "1w", today: true });
    expect(find(r, addDays(today, -6)).from).toBe("1w");
    expect(find(r, addDays(today, -7)).from).toBe("1m");
    expect(find(r, addDays(today, -29)).from).toBe("1m");
    expect(find(r, addDays(today, -30)).from).toBe("3m");
    expect(find(r, addDays(today, -90)).from).toBe("3m");
    expect(find(r, addDays(today, -91)).from).toBe("6m");
    expect(find(r, addDays(today, -181)).from).toBe("6m");
    expect(find(r, addDays(today, -182))?.from).toBe("out");
  });

  it("gives a column the narrowest from of its days, ignoring out", () => {
    const r = build();
    expect(r.columns[r.columns.length - 1].from).toBe("1w");
    expect(r.columns[0].from).toBe("6m");
    const firstWithOut = r.columns[0].days.filter((d) => d.from === "out");
    for (const d of firstWithOut) expect(d.day < addDays(today, -181)).toBe(true);
  });

  it("has tiles for the last seven days, oldest first", () => {
    const r = build();
    expect(r.tiles.map((d) => d.day)).toEqual(["2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11"]);
  });

  it("flags today once", () => {
    expect(build().columns.flatMap((c) => c.days).filter((d) => d.today).map((d) => d.day)).toEqual([today]);
  });

  it("uses the learner's today, which can differ from UTC's today", () => {
    const instant = Date.parse("2026-11-11T23:30:00Z");
    const learnerToday = localDay(instant, "Pacific/Auckland");
    expect(learnerToday).toBe("2026-11-12");
    const r = build({ "2026-11-12": 120 }, {}, learnerToday);
    expect(find(r, "2026-11-12")).toMatchObject({ state: "watched", today: true, minutes: 2 });
  });

  it("has no field that counts consecutive days, missed days or losses", () => {
    const r = build({ "2026-11-09": 900 });
    expect(Object.keys(r).sort()).toEqual(["columns", "summaries", "tiles"]);
    expect(JSON.stringify(r)).not.toMatch(/streak|missed|lost|broken|future/i);
  });
});

describe("summarize", () => {
  const seconds: Record<string, number> = {
    [today]: 20 * 60, // ago 0
    "2026-11-05": 5 * 60, // ago 6
    "2026-11-04": 10 * 60, // ago 7: 1 month, not 1 week
    "2026-10-13": 15 * 60, // ago 29
    "2026-10-12": 30 * 60, // ago 30: 3 months, not 1 month
    "2026-08-13": 40 * 60, // ago 90
    "2026-08-12": 50 * 60, // ago 91: 6 months only
    "2026-05-15": 60 * 60, // ago 180
  };
  const added = { "2026-11-05": 5, "2026-05-14": 2 }; // ago 6 and ago 181
  const r = build(seconds, added);
  const days = r.columns.flatMap((c) => c.days);

  it("counts watched days and minutes for the last N days, today included", () => {
    expect(r.summaries["1w"]).toEqual({ watchedDays: 2, totalMinutes: 20 + 5 + 5 });
    expect(r.summaries["1m"]).toEqual({ watchedDays: 4, totalMinutes: 30 + 10 + 15 });
    expect(r.summaries["3m"]).toEqual({ watchedDays: 6, totalMinutes: 55 + 30 + 40 });
    expect(r.summaries["6m"]).toEqual({ watchedDays: 9, totalMinutes: 125 + 50 + 60 + 2 });
  });

  it("always equals the sum over the days drawn for that range", () => {
    for (const range of RANGES.map((x) => x.id as RangeId)) {
      const days0 = RANGES.find((x) => x.id === range)!.days;
      const drawn = days.filter((d) => d.ago < days0 && d.state === "watched");
      expect(r.summaries[range]).toEqual({ watchedDays: drawn.length, totalMinutes: drawn.reduce((n, d) => n + d.minutes, 0) });
      expect(summarize(days, range)).toEqual(r.summaries[range]);
    }
  });

  it("is zero and kind for an empty period", () => {
    const empty = build();
    for (const range of ["1w", "1m", "3m", "6m"] as const) expect(empty.summaries[range]).toEqual({ watchedDays: 0, totalMinutes: 0 });
    expect(formatSummary(empty.summaries["3m"])).toBe("0 days, 0h 0m in this period");
  });

  it("reads like the design", () => {
    expect(formatSummary({ watchedDays: 34, totalMinutes: 680 })).toBe("34 days, 11h 20m in this period");
    expect(formatSummary({ watchedDays: 1, totalMinutes: 5 })).toBe("1 day, 0h 5m in this period");
  });
});

describe("words", () => {
  it("writes the long date from the day string, never shifted", () => {
    expect(formatDayLong("2026-11-10")).toBe("Tuesday 10 November");
    expect(formatDayLong("2026-03-01")).toBe("Sunday 1 March");
  });

  it("labels a day with its minutes, a rest day or today", () => {
    expect(formatDayLabel("2026-11-10", 14, today)).toBe("Tuesday 10 November, 14 minutes");
    expect(formatDayLabel("2026-11-10", 1, today)).toBe("Tuesday 10 November, 1 minute");
    expect(formatDayLabel("2026-11-10", 0, today)).toBe("Tuesday 10 November, rest day");
    expect(formatDayLabel(today, 12, today)).toBe("Wednesday 11 November, 12 minutes, today");
    expect(formatDayLabel(today, 0, today)).toBe("Wednesday 11 November, rest day, today");
  });

  it("writes the line under the calendar", () => {
    expect(detailText(today, 14, today)).toBe("Today · 14 minutes watched");
    expect(detailText(today, 0, today)).toBe("Today · Rest day");
    expect(detailText("2026-11-10", 14, today)).toBe("Tuesday 10 November · 14 minutes watched");
    expect(detailText("2026-11-10", 1, today)).toBe("Tuesday 10 November · 1 minute watched");
    expect(detailText("2026-11-08", 0, today)).toBe("Sunday 8 November · Rest day");
  });

  it("uses no streak, missed or lost wording", () => {
    const text = [formatDayLabel("2026-11-10", 0, today), detailText("2026-11-08", 0, today), formatSummary({ watchedDays: 0, totalMinutes: 0 })].join(" ");
    expect(text).not.toMatch(/streak|missed|lost|broken|behind/i);
  });
});

describe("moveFocus", () => {
  // Three weeks, Monday 2026-10-19 to Wednesday 2026-11-11, with a gap: the 3rd and 4th of the first week are blank (not visible).
  const visible: string[] = [];
  for (let d = "2026-10-19"; d <= today; d = addDays(d, 1)) if (d !== "2026-10-21" && d !== "2026-10-22") visible.push(d);

  it("moves one week with left and right, in the same weekday", () => {
    expect(moveFocus(visible, "2026-11-04", "ArrowLeft")).toBe("2026-10-28");
    expect(moveFocus(visible, "2026-10-28", "ArrowRight")).toBe("2026-11-04");
  });

  it("moves one day with up and down", () => {
    expect(moveFocus(visible, "2026-11-04", "ArrowUp")).toBe("2026-11-03");
    expect(moveFocus(visible, "2026-11-04", "ArrowDown")).toBe("2026-11-05");
  });

  it("goes to the first and last day of the week with Home and End", () => {
    expect(moveFocus(visible, "2026-11-04", "Home")).toBe("2026-11-02");
    expect(moveFocus(visible, "2026-11-04", "End")).toBe("2026-11-08");
    expect(moveFocus(visible, "2026-11-10", "End")).toBe(today); // this week ends at today
  });

  it("skips blank cells and stays put at an edge", () => {
    expect(moveFocus(visible, "2026-10-20", "ArrowDown")).toBe("2026-10-20"); // 21st is blank
    expect(moveFocus(visible, "2026-10-19", "ArrowLeft")).toBe("2026-10-19");
    expect(moveFocus(visible, "2026-10-19", "ArrowUp")).toBe("2026-10-19");
    expect(moveFocus(visible, today, "ArrowDown")).toBe(today);
    expect(moveFocus(visible, today, "ArrowRight")).toBe(today);
  });

  it("moves one day left and right in the 1 week tiles", () => {
    const tiles = ["2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11"];
    expect(moveFocus(tiles, "2026-11-07", "ArrowLeft", "tiles")).toBe("2026-11-06");
    expect(moveFocus(tiles, "2026-11-07", "ArrowRight", "tiles")).toBe("2026-11-08");
    expect(moveFocus(tiles, "2026-11-07", "Home", "tiles")).toBe("2026-11-05");
    expect(moveFocus(tiles, "2026-11-07", "End", "tiles")).toBe("2026-11-11");
    expect(moveFocus(tiles, "2026-11-05", "ArrowLeft", "tiles")).toBe("2026-11-05");
  });
});

describe("weekStrip", () => {
  it("returns Monday to Sunday with today marked", () => {
    const strip = weekStrip({ today, watchedByDay: { "2026-11-09": 600 }, addedDays: ["2026-11-10"] });
    expect(strip.map((d) => d.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(strip.map((d) => d.state)).toEqual(["watched", "watched", "rest", "future", "future", "future", "future"]);
    expect(strip.find((d) => d.today)?.label).toBe("Wed");
  });

  it("treats today as watched when it has counted time", () => {
    const strip = weekStrip({ today, watchedByDay: { [today]: 1500 }, addedDays: [] });
    expect(strip[2]).toMatchObject({ state: "watched", today: true });
  });

  it("still starts the window on a Monday", () => {
    expect(mondayOf(rhythmStart(today))).toBe(rhythmStart(today));
  });
});
