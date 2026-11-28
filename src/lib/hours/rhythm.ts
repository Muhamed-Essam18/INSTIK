// The rhythm view: minutes watched per day over the last 1 week to 6 months. Pure. There is no streak anywhere: nothing here counts
// consecutive days, days missed or days lost. A day is either watched (with minutes) or a rest day, and days to come are not drawn.
import { addDays, daysBetween, mondayOf } from "./days";

/** Counted seconds a day needs before it shows as watched (added time always counts). */
export const WATCHED_DAY_SECONDS = 60;

export type RangeId = "1w" | "1m" | "3m" | "6m";
export const RANGES: readonly { id: RangeId; label: string; days: number }[] = [
  { id: "1w", label: "1 week", days: 7 },
  { id: "1m", label: "1 month", days: 30 },
  { id: "3m", label: "3 months", days: 91 },
  { id: "6m", label: "6 months", days: 182 },
];
export const DEFAULT_RANGE: RangeId = "3m";
const RANGE_ORDER: Record<RangeId, number> = { "1w": 0, "1m": 1, "3m": 2, "6m": 3 };
const MAX_DAYS = 182;
/** Most week columns the rhythm ever holds: 182 days can touch 27 Monday-to-Sunday weeks. */
export const RHYTHM_WEEKS = 27;

/** A saved or posted range, or the default for anything unknown. */
export function parseRange(value: unknown): RangeId {
  return RANGES.some((r) => r.id === value) ? (value as RangeId) : DEFAULT_RANGE;
}
export const rangeDays = (range: RangeId): number => RANGES.find((r) => r.id === range)!.days;

export type RhythmState = "watched" | "rest";
export type DayStep = 0 | 1 | 2 | 3;
/** The smallest range whose period holds the day, or "out" when it is before the 6 month period. */
export type From = RangeId | "out";
export type RhythmDay = { day: string; ago: number; minutes: number; state: RhythmState; step: DayStep; today: boolean; from: From };
/** One Monday-to-Sunday column (the last one ends at today). `from` is the narrowest `from` of its days, ignoring "out". */
export type RhythmColumn = { days: RhythmDay[]; from: RangeId };
export type Summary = { watchedDays: number; totalMinutes: number };
export type Rhythm = {
  columns: RhythmColumn[];
  /** The last seven days, oldest first, for the 1 week tiles. */
  tiles: RhythmDay[];
  summaries: Record<RangeId, Summary>;
};

type Source = { today: string; secondsByDay: Readonly<Record<string, number>>; addedMinutesByDay: Readonly<Record<string, number>> };

/** Whole minutes: counted seconds rounded down, plus added minutes. */
export const minutesOf = (seconds: number, addedMinutes: number): number => Math.floor(Math.max(0, seconds) / 60) + Math.max(0, addedMinutes);

/** Rest day, under 10, 10 to 19, 20 or more. */
export function stepOf(minutes: number): DayStep {
  if (minutes < 1) return 0;
  if (minutes < 10) return 1;
  if (minutes < 20) return 2;
  return 3;
}

function fromOf(ago: number): From {
  for (const r of RANGES) if (ago < r.days) return r.id;
  return "out";
}

function buildDay(day: string, today: string, seconds: number, added: number): RhythmDay {
  const ago = daysBetween(day, today);
  const watched = seconds >= WATCHED_DAY_SECONDS || added > 0;
  const minutes = watched ? minutesOf(seconds, added) : 0;
  return { day, ago, minutes, state: watched ? "watched" : "rest", step: stepOf(minutes), today: day === today, from: fromOf(ago) };
}

/** Totals for one range over days already built: watched days and minutes with `0 <= ago < days`. */
export function summarize(days: readonly RhythmDay[], range: RangeId): Summary {
  const limit = rangeDays(range);
  let watchedDays = 0;
  let totalMinutes = 0;
  for (const d of days) {
    if (d.ago < 0 || d.ago >= limit || d.state !== "watched") continue;
    watchedDays += 1;
    totalMinutes += d.minutes;
  }
  return { watchedDays, totalMinutes };
}

/** The first day of the rhythm window (a Monday), for querying. */
export const rhythmStart = (today: string): string => mondayOf(addDays(today, -(MAX_DAYS - 1)));

/** Week columns, Monday first, from the week of the 6 month start to the week that holds today (which stops at today). */
export function buildRhythm({ today, secondsByDay, addedMinutesByDay }: Source): Rhythm {
  const first = rhythmStart(today);
  const weeks = daysBetween(first, mondayOf(today)) / 7 + 1;
  const columns: RhythmColumn[] = [];
  const all: RhythmDay[] = [];
  for (let w = 0; w < weeks; w++) {
    const days: RhythmDay[] = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(first, w * 7 + d);
      if (day > today) break;
      days.push(buildDay(day, today, secondsByDay[day] ?? 0, addedMinutesByDay[day] ?? 0));
    }
    const inRange = days.filter((d): d is RhythmDay & { from: RangeId } => d.from !== "out");
    const from = inRange.reduce<RangeId>((best, d) => (RANGE_ORDER[d.from] < RANGE_ORDER[best] ? d.from : best), "6m");
    columns.push({ days, from });
    all.push(...days);
  }
  const summaries = Object.fromEntries(RANGES.map((r) => [r.id, summarize(all, r.id)])) as Record<RangeId, Summary>;
  return { columns, tiles: all.filter((d) => d.ago < 7), summaries };
}

// ---- Words -------------------------------------------------------------------------------------------------------------------

function part(day: string, options: Intl.DateTimeFormatOptions, type: Intl.DateTimeFormatPartTypes): string {
  const [y, m, d] = day.split("-").map(Number);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).formatToParts(new Date(Date.UTC(y, m - 1, d)));
  return parts.find((p) => p.type === type)!.value;
}

/** "Tuesday 12 November". Built in UTC from the day string, so it never shifts a day. */
export const formatDayLong = (day: string): string =>
  `${part(day, { weekday: "long" }, "weekday")} ${part(day, { day: "numeric" }, "day")} ${part(day, { month: "long" }, "month")}`;

/** "Tue". */
export const formatWeekdayShort = (day: string): string => part(day, { weekday: "short" }, "weekday");

const minutesWords = (minutes: number): string => `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;

/** The accessible label and the hover text of a day: "Tuesday 12 November, 14 minutes", "…, rest day", ", today" added for today. */
export function formatDayLabel(day: string, minutes: number, today: string): string {
  return `${formatDayLong(day)}, ${minutes > 0 ? minutesWords(minutes) : "rest day"}${day === today ? ", today" : ""}`;
}

/** The line under the calendar: "Today · 14 minutes watched", "Tuesday 12 November · Rest day". */
export function detailText(day: string, minutes: number, today: string): string {
  return `${day === today ? "Today" : formatDayLong(day)} · ${minutes > 0 ? `${minutesWords(minutes)} watched` : "Rest day"}`;
}

/** "34 days, 11h 20m in this period". */
export function formatSummary({ watchedDays, totalMinutes }: Summary): string {
  return `${watchedDays} ${watchedDays === 1 ? "day" : "days"}, ${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m in this period`;
}

// ---- Keyboard ----------------------------------------------------------------------------------------------------------------

export type FocusKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";
export const FOCUS_KEYS: readonly string[] = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];

/**
 * Where focus goes from `current` among the drawn days (`visible`, oldest first, blank cells left out). In the week-column grid, left and
 * right move one week (same weekday), up and down one day, Home and End to the first and last day of that week. In the 1 week tiles,
 * left and right move one day and Home and End go to the first and last tile. At an edge the day stays put.
 */
export function moveFocus(visible: readonly string[], current: string, key: FocusKey, layout: "grid" | "tiles" = "grid"): string {
  const has = new Set(visible);
  const step = (n: number) => (has.has(addDays(current, n)) ? addDays(current, n) : current);
  switch (key) {
    case "ArrowUp":
      return step(-1);
    case "ArrowDown":
      return step(1);
    case "ArrowLeft":
      return step(layout === "grid" ? -7 : -1);
    case "ArrowRight":
      return step(layout === "grid" ? 7 : 1);
    case "Home":
    case "End": {
      const pool = layout === "grid" ? visible.filter((d) => mondayOf(d) === mondayOf(current)) : visible;
      if (pool.length === 0) return current;
      return key === "Home" ? pool[0] : pool[pool.length - 1];
    }
  }
}

// ---- Done for today's week strip (unchanged) ----------------------------------------------------------------------------------

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type DayState = "watched" | "rest" | "future";
export type StripDay = { day: string; label: (typeof WEEKDAYS)[number]; state: DayState; today: boolean };

/** This week, Monday to Sunday, for the Done screen. */
export function weekStrip({
  today,
  watchedByDay,
  addedDays,
}: {
  today: string;
  watchedByDay: Readonly<Record<string, number>>;
  addedDays: Iterable<string>;
}): StripDay[] {
  const added = new Set(addedDays);
  const monday = mondayOf(today);
  return WEEKDAYS.map((label, i) => {
    const day = addDays(monday, i);
    const state: DayState = day > today ? "future" : (watchedByDay[day] ?? 0) >= WATCHED_DAY_SECONDS || added.has(day) ? "watched" : "rest";
    return { day, label, state, today: day === today };
  });
}
