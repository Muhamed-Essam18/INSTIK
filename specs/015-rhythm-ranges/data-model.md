# Data Model: Rhythm Ranges and Per-Day Minutes

## Stored (one change)

**User.rhythmRange**: `String?`, one of `"1w" | "1m" | "3m" | "6m"`, null meaning the default `"3m"`. One value per learner (not per language). Checked in code
(zod enum on write, `parseRange` on read, anything else reads as `"3m"`). Migration: add the nullable column; no backfill.

No other table changes. `WatchSession(day, seconds)` and `ManualTime(day, minutes)` already hold local days and use the `[userId, languageCode, day]` indexes.
`ManualTime.minutes` is 1 to 600 (checked in code), so added time is always a whole number of minutes of at least 1.

## Read model (pure, `lib/hours/rhythm.ts`)

- **RangeId**: `"1w" | "1m" | "3m" | "6m"`; `RANGES`: id, label ("1 week", "1 month", "3 months", "6 months"), `days` (7, 30, 91, 182). Each range is the last
  `days` days ending today (today included).
- **Source**: `{ today, secondsByDay: Record<day, number>, addedMinutesByDay: Record<day, number> }`.
- **DayStep**: `0` rest, `1` under 10, `2` 10 to 19, `3` 20 or more.
- **RhythmDay**: `{ day, ago, minutes, state: "watched" | "rest", step, today, from: RangeId | "out" }`.
  - `minutes` = floor(counted seconds / 60) + added minutes; always at least 1 for a watched day.
  - `ago` = days before today (0 for today). No day after today is built: like the design, the grid ends at today and this week's column is shorter.
  - `state`: `watched` if counted seconds >= 60 (`WATCHED_DAY_SECONDS`) or the day has added time; otherwise `rest`.
    Under 60 counted seconds with no added time is a rest day.
  - `step`: 0 for a rest day; 1 when watched and `minutes` < 10; 2 for 10 to 19; 3 for 20 and over.
  - `from` (the one rule): the smallest range whose period (`ago` from 0 to `days - 1`) contains the day; `"out"` for days before the 6-month period.
- **RhythmColumn**: `{ days: RhythmDay[7], from: RangeId }` where `from` is the narrowest `from` among the column's days, ignoring `out`.
  Layout rule: a day whose `from` is wider than the active range, or is `out`, is a blank cell (`visibility: hidden`); a column whose `from` is wider than the active range is not drawn.
- **Rhythm**: `{ columns: RhythmColumn[] (up to 27, Monday first, the last holding today), tiles: RhythmDay[7] (last 7 days, oldest first), summaries: Record<RangeId, Summary> }`.
- **Summary**: `{ watchedDays, totalMinutes }` for days with `0 <= ago < range.days`, with `state = watched`. Always equals the sum over the days drawn for that range.
- **Copy**: `formatSummary` gives "N days, Xh Ym in this period" ("1 day"); `detailText` gives "Today · N minutes watched", "Today · Rest day", or "<weekday day month> · N minutes watched" / "· Rest day".
- **Focus move**: `moveFocus(visible: string[][], current: string, key)` returns the next day to focus, or the same day at an edge.

Nothing counts consecutive days, missed days or losses.

## State transitions

Client only: `range` (initial from the saved preference) and `selectedDay` (initially today). Changing the range sets the selection back to today.
