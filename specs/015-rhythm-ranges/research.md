# Research: Rhythm Ranges and Per-Day Minutes

## R1. Where minutes per day come from, and the "one query" ask
- **Decision**: Reuse the existing storage. `WatchSession.day` is already the learner's local day (written through `splitByLocalDay`), so no bucketing of raw
  timestamps happens at read time. Per day: `sum(WatchSession.seconds)` plus `sum(ManualTime.minutes) * 60`. `getRhythmSource` becomes two grouped reads in
  parallel (one per table, each on the `[userId, languageCode, day]` index, window `day >= start`), and returns `secondsByDay` and `addedMinutesByDay`.
  `getRoadmapView` already loads every watch and added row for the totals, so it builds the same two maps from them with no extra database work.
- **Why not a single statement**: the two sources live in two tables; a `UNION ALL` would need a raw query that bypasses Prisma typing for a saving of one
  parallel round trip. Two indexed grouped reads, run together, meet the intent (indexed, bounded to 182 days, no row-per-session transfer).
- **Alternatives**: raw SQL union (rejected above); a daily summary table (rejected: a second source of truth that could disagree with Hours, against III).

## R2. Time zone and midnight
- **Decision**: Days in the window are computed from `todayIn(timeZone, nowMs)`, `addDays`, `mondayOf` and `daysBetween` in `lib/hours/days.ts`. The pure
  builder takes `today` and the two maps; it never reads the clock or the zone. Bucketing tests build days with `splitByLocalDay` for a session that crosses
  local midnight in UTC, Africa/Cairo, Asia/Kolkata (+5:30), Asia/Kathmandu (+5:45) and a DST changeover, then assert minutes land on the right day.
- **Added time** is stored with the day the learner chose, so it needs no bucketing.

## R3. Ranges (follows the design)
- **Decision**: ids `1w`, `1m`, `3m`, `6m` with day counts 7, 30, 91, 182. Every range is the last N days ending today (today included), as in
  `Progress.dc.html`. The period for a range is `today - (N - 1)` to `today`.
- **`from` rule (one rule, used by the data model, the markup and the CSS)**: each day gets `from`, the smallest range whose period contains it
  (`1w`, `1m`, `3m`, `6m`), or `out` if it is before the 6-month period. No day after today is built (as in the design), so there is no "not yet" state: the last column simply ends at today.
  - A **day** is drawn as a blank cell (`visibility: hidden`, keeping its place so the weekdays line up) when its `from` is wider than the active range, or is `out`.
  - A **column** gets `from` = the narrowest `from` of its days (ignoring `out`); a column whose `from` is wider than the active range is not drawn at all (`display: none`).
  - Single days are never removed from the layout.
- **Why the grid always holds up to 27 columns**: 182 days span 26 or 27 Monday-to-Sunday columns. One server render serves all four ranges.
- **1 week** is a separate block of seven tiles (the last 7 days, oldest first), not part of the column grid.

## R4. Colour is never the only signal (no marks on days)
- **Decision**: the four steps are four shades that differ in lightness, taken from the design (`#fff4e6` with a hairline border, `#c4ebe4`, `#6fcbbc`, `#19a38f`),
  mapped to existing tokens (a missing token is added with the design hex). Beyond colour: (1) every day button has `aria-label` and `title` equal to the same
  text ("Tuesday 12 November, 14 minutes", "Tuesday 12 November, rest day", "today" is added for today); (2) the selected
  day shows its minutes in the line below the calendar; (3) the selected day has an outline and `aria-pressed`; today keeps an outline. No dots or other marks.
- **Alternatives rejected**: dots or patterns in cells (not in the approved design, would need a design change first, hard to read at 14 px).

## R5. Server-rendered grid with a small client shell
- **Decision**: `RhythmGrid` (Server Component) renders everything and passes it as `children` into `RhythmShell` (client), the documented pattern for
  nesting Server Components inside Client Components. The shell renders the heading row (title, "Show" select), sets `data-range` on its wrapper and holds the
  detail line; the server-rendered grid, key and summaries are its children. CSS shows the matching layout and applies the `from` rule above. The initial
  `data-range` comes from the saved preference, so the first paint is already right.
- **Selected day and detail line** live in the shell. Day buttons are plain server buttons with `data-day`, `data-minutes` and `data-label`; the shell uses
  one delegated click handler and reads those attributes. No per-day client component. Today is selected on first render and whenever the range changes.
- **Roving tabindex**: exactly one visible day has `tabindex=0` (the selected day, which always exists); the rest `-1`. The shell applies this to the DOM in
  an effect after hydration and after every range or selection change, over the visible layout's days only. Before hydration every day is a normal tabbable
  button (safe, if long), so nothing breaks without JavaScript.
- **Arrow keys**: Left and Right move one week (same weekday), Up and Down move one day, Home and End go to the first and last day of the week, skipping
  blank, hidden and not-yet days. The rule is the pure `moveFocus(visible, current, key)` so it is tested without a DOM.
- **Hover**: `title` on each button gives the date and minutes on hover; no tooltip library.
- **Alternative rejected**: render the grid in the client from a serialised array (simpler, but leaves the grid on the client and ships the data twice).

## R6. Remembering the range
- **Decision**: new nullable `User.rhythmRange` (string), validated in code against the four ids like other small settings (`ManualTime.minutes` is also checked
  in code). Null reads as `3m`. A server action `saveRhythmRange` (zod enum, `requireLearner`) writes it; the shell calls it after the change inside a
  transition, ignores failure silently (the range still applies for this visit) and does not wait for it.
- **Browser copy**: not needed, because the server renders the saved range.
- **Alternatives**: enum column (migration churn when ranges change), per-language preference (spec says one choice), cookie (not shared across devices).

## R7. Phone layout (follows the design)
- **Decision**: cell sizes are the design's: 30 px for 1 month, 22 px for 3 months, 14 px for 6 months, with 6 px gaps and 6 px radius above 16 px, 4 px gaps
  and 4 px radius at 14 px; weekday labels (Mon, Wed, Fri, Sun) at 11 px. The grid is a flex row with `overflow-x: auto` inside the card. On load, and
  whenever the range changes, the shell sets `scrollLeft` to the end so the latest week (today) is in view. The page itself never scrolls sideways (`min-width: 0`
  on the card). 1 week is seven columns of tiles 72 px tall (radius 16 px) that fit at 360 px.
- **Not pursued**: shrinking cells to fit (would break the design's sizes and the 14 px minimum).
- **Verified by**: a unit test for the scroll-to-latest rule and the scroll container; the quickstart's 360 px check.

## R8. Formatting and rules
- Whole minutes, rounded down (`floor(total seconds / 60)`, plus added minutes). The existing `WATCHED_DAY_SECONDS` (60) rule is kept: a day with under 60
  counted seconds and no added time is a rest day. Added time is 1 to 600 whole minutes, so any added time makes the day watched with at least 1 minute;
  an "under 1 minute" label can never be needed and is not built.
- Step 1 is any watched day with under 10 minutes; step 2 is 10 to 19; step 3 is 20 or more; step 0 is a rest day.
- Summary copy follows the design: `"N days, Xh Ym in this period"` with `X = floor(total / 60)` and `Y = total % 60` ("1 day" for one). The detail line reads
  `"Today · N minutes watched"` / `"Today · Rest day"` for today and `"Tuesday 12 November · N minutes watched"` for other days ("1 minute watched").

## R9. Next.js notes
- `cacheComponents: true`: the Roadmap screen already reads the session and sits in a Suspense boundary; nothing here adds uncached reads outside it.
- The action revalidates nothing: the shell holds the chosen range locally, so no refresh is needed.
