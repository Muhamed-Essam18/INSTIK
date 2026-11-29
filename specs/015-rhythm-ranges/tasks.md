# Tasks: Rhythm Ranges and Per-Day Minutes

**Input**: Design documents from `/specs/015-rhythm-ranges/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md) and `docs/design/Progress.dc.html` (rhythm section: shades, sizes, copy).

**Prerequisites**: Read `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md` and `07-mutating-data.md` before T010 and T013 (AGENTS.md).

**Tests**: Requested in the plan (bucketing across midnight and time zones, thresholds, summary, keyboard navigation) and required by constitution IX. Test tasks come before the code they cover.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 shading and labels, US2 range dropdown and remembering, US3 read one day, US4 summary, US5 fits the screen

## Phase 1: Setup

- [X] T001 Add `rhythmRange String?` to `model User` in `prisma/schema.prisma` (comment: "Rhythm view range: 1w, 1m, 3m or 6m, checked in code; null means 3m") and create the migration with `npx prisma migrate dev --name rhythm_range` in `prisma/migrations/`; run `npx prisma generate`.

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the pure module and the query, so every story reads the same minutes.

- [X] T002 [P] Write failing tests in `tests/unit/hours/rhythm-buckets.test.ts`: build days with `splitByLocalDay` for a session crossing local midnight in UTC, Africa/Cairo, Asia/Kolkata (+5:30), Asia/Kathmandu (+5:45) and a DST changeover, then assert the minutes per day from `buildRhythm` land on the right local days and sum to the session length.
- [X] T003 [P] Extend `tests/unit/hours/rhythm.test.ts` with failing tests: `minutesOf` rounds down and adds added minutes; `stepOf` gives 0 for a rest day, 1 for a watched day under 10 minutes (9 min 59 s is step 1), 2 for 10 to 19, 3 for 20 and over; under 60 counted seconds with no added time is a rest day (step 0), and any added time makes a watched day with at least 1 minute; `buildRhythm` returns up to 27 Monday-first columns ending with the week that holds today, `tiles` are the last 7 days oldest first, no day after today is built (this week's column ends at today); each day has `ago` and `from` per the single rule in `data-model.md` (`1w`, `1m`, `3m`, `6m`, `out`; days after today get `1w`); each column's `from` is the narrowest `from` of its days ignoring `out`; no field counts consecutive or missed days.
- [X] T004 Update `src/lib/hours/rhythm.ts` to pass T002 and T003: add `RangeId`, `RANGES` (`1w` 7, `1m` 30, `3m` 91, `6m` 182 days, labels "1 week", "1 month", "3 months", "6 months", each the last N days ending today), `DEFAULT_RANGE = "3m"`, `parseRange(value): RangeId` (anything unknown gives `"3m"`), `minutesOf`, `stepOf`, and change `buildRhythm({ today, secondsByDay, addedMinutesByDay })` to return `{ columns, tiles, summaries }` per `data-model.md`. Keep the 60-second `WATCHED_DAY_SECONDS` rule. Keep `weekStrip` (still takes `addedDays`) and its behaviour unchanged; update `RHYTHM_WEEKS` and `rhythmStart` for the 27-column window. Use only `addDays`, `mondayOf` and `daysBetween` from `src/lib/hours/days.ts`.
- [X] T005 Update `getRhythmSource` and `getRoadmapView` in `src/lib/hours/queries.ts`: `getRhythmSource` returns `{ watchedByDay, addedDays, secondsByDay, addedMinutesByDay }` from two parallel grouped reads (`watchSession` summing `seconds`, `manualTime` summing `minutes`, both `by: ["day"]`, `day >= dayToDate(fromDay)`, filtered by `userId` and `languageCode`). `getRoadmapView` builds `secondsByDay` and `addedMinutesByDay` from the rows it already loads (no new query), calls the new `buildRhythm`, and returns `rhythmRange: parseRange(user.rhythmRange)` (add `rhythmRange` to its `user` select). Fix the call in `getDoneView` and any other `buildRhythm` caller. First add a failing test `tests/unit/hours/rhythm-source.test.ts` (style of `tests/unit/hours/daily-goals.test.ts`): rows for another language never appear in the minutes, and `rhythmRange` is the same whichever language is read.
- [X] T006 [P] Update existing tests broken by the new signature: `tests/unit/hours/rhythm.test.ts` (old 8-week cases), `tests/unit/hours/RoadmapScreen.test.tsx`, `tests/unit/hours/DoneScreen.test.tsx`, `tests/unit/hours/daily-goals.test.ts` if affected; keep their intent.

**Checkpoint**: `npx vitest run tests/unit/hours/rhythm tests/unit/hours/rhythm-buckets tests/unit/hours/rhythm-source` passes.

---

## Phase 3: User Story 1 - See how much I watched each day (P1) MVP

**Goal**: each day shaded by minutes in four steps (four shades differing in lightness, as in the design), with a Less to More key and a text label on every day. No dots or marks.

**Independent Test**: seed 0, 6, 14 and 25 minute days; four shades appear, the key matches, every day has a label.

- [X] T007 [P] [US1] Rewrite `tests/unit/hours/RhythmGrid.test.tsx` (failing first): every day is a `button` with `data-day`, `data-minutes`, `data-step`, `data-from`, and `aria-label` equal to `title`, such as "Tuesday 12 November, 14 minutes", "Tuesday 12 November, rest day", with ", today" added for today; steps map to 0, 1, 2, 3; no cell is drawn for days after today; blank cells (before the period start) are hidden, unlabelled and not focusable; the key shows "Less", four swatches and "More"; no day or key element contains dots or marks; the "No streaks. A rest day never costs you anything." note and the heading remain; no streak, missed or lost wording.
- [X] T008 [P] [US1] Add `formatDayLabel(day, minutes, state, today)` and `formatDayLong(day)` (for example "Tuesday 12 November") to `src/lib/hours/rhythm.ts`, using `Intl` with `timeZone: "UTC"` on the day string so the label never shifts a day; "1 minute", "N minutes", "rest day", ", today". No "under 1 minute" wording (added time is always at least 1 minute).
- [X] T009 [US1] First update the design (constitution VI, design before code): in `docs/design/Progress.dc.html` make the 1 week tiles show the minutes under the weekday (for example "Fri" and "14 min"; a rest day shows no minutes), and note the change in `docs/design/README.md`. Then add the four shades and the design's cell sizes to `src/app/globals.css` using existing tokens (rest `#fff4e6` with a hairline border, then `#c4ebe4`, `#6fcbbc`, `#19a38f`; if a token for one is missing, add it to `docs/design-tokens.json` and the Tailwind theme in the same task): 30 px cells for 1 month, 22 px for 3 months, 14 px for 6 months; 6 px gaps and 6 px radius above 16 px, 4 px gaps and 4 px radius at 14 px; 1 week tiles 72 px tall with 16 px radius and 10 px gaps; selected-day outline 2 px (3 px on tiles) in `ink`; weekday labels 11 px. No dots or `::after` marks.
- [X] T010 [US1] Rewrite `src/components/roadmap/RhythmGrid.tsx` as a Server Component: render the 1 week tiles block and the week-column grid (up to 27 columns, weekday labels Mon, Wed, Fri, Sun `aria-hidden`, newest week at the right inside a scroll container), every day as `<button type="button">` per `contracts/rhythm-ui.md`, blank cells for days before the period start, the Less to More key with the same four shades, and the "No streaks" note. Props: `rhythm` and `range`. Render both layouts and put `data-range={range}` on the wrapper. Do not add interactivity yet.
- [X] T011 [US1] Update `src/components/screens/RoadmapScreen.tsx` to pass `view.rhythm` and `view.rhythmRange` to `RhythmGrid`.

**Checkpoint**: Roadmap shows shaded days, labels and key (3 months, no dropdown yet). T007 passes.

---

## Phase 4: User Story 2 - Choose how far back to look (P1)

**Goal**: "Show" dropdown with four ranges, default 3 months, saved to the account.

**Independent Test**: new learner sees "3 months"; pick "1 week", reload and sign in elsewhere: still "1 week".

- [X] T012 [P] [US2] Write failing `tests/unit/hours/rhythm-range-action.test.ts`: accepts each of `1w`, `1m`, `3m`, `6m`; rejects anything else and extra keys with `{ ok: false, code: "invalid" }`; calls `requireLearner` and saves only for that learner's id; returns `{ ok: true }`. Follow the mocking style of `tests/unit/hours/SessionSettings.test.tsx`.
- [X] T013 [US2] Add `saveRhythmRange(userId, range)` to `src/lib/hours/service.ts` (`db().user.update`) and `saveRhythmRange(raw)` to `src/lib/hours/settings-actions.ts` (zod `z.object({ range: z.enum(["1w","1m","3m","6m"]) }).strict()`, `requireLearner(settingsPath())`, returns `{ ok: true } | { ok: false, code: "invalid" }`), per `contracts/rhythm-range-action.md`. No revalidation.
- [X] T014 [P] [US2] Write failing `tests/unit/hours/RhythmShell.test.tsx` (range part): renders a labelled "Show" select with options 1 week, 1 month, 3 months, 6 months set to the `initialRange`; changing it sets `data-range` on the wrapper at once, calls `saveRhythmRange` with the new id, and still works when the save rejects (no error shown); the select is keyboard operable.
- [X] T015 [US2] Create `src/components/roadmap/RhythmShell.tsx` (`"use client"`): takes `initialRange` and `children` (the server-rendered grid, key and summaries). It renders the whole heading row itself (the `h2` with id `rhythm-heading` "Your rhythm" and the "Show" select, 44 px tall, per `Progress.dc.html`), the wrapper with `data-range`, and the detail line area below `children`. It owns `range` state, calls `saveRhythmRange` in a transition and ignores failure. In `RhythmGrid.tsx`, wrap the grid, key and summaries in `<RhythmShell>` and remove the old heading.
- [X] T016 [US2] Add the range visibility rules to `src/app/globals.css`, one rule for all ranges: with `data-range="1w"` show the tiles block and hide the grid block; otherwise hide the tiles block. Within the grid, a **day** whose `data-from` is wider than the active range, or is `out`, gets `visibility: hidden` (it keeps its place in the column so weekdays line up; never `display: none` on a day); a **column** whose `data-from` is wider than the active range gets `display: none`. Order of `data-from`: 1w, 1m, 3m, 6m. Respect `prefers-reduced-motion` (no transitions).

**Checkpoint**: switching range is instant, survives reload and a second device.

---

## Phase 5: User Story 3 - Read one day's minutes (P1)

**Goal**: today is selected on open; hover shows date and minutes; click or tap changes the detail line; keyboard works with roving tabindex.

**Independent Test**: the line reads "Today · N minutes watched"; tap a 14-minute day: "Tuesday 12 November · 14 minutes watched"; a rest day: "· Rest day"; arrows move between days.

- [X] T017 [P] [US3] Add failing tests to `tests/unit/hours/rhythm.test.ts` for `moveFocus(visible, current, key)`: Left and Right move one week (same weekday), Up and Down one day, Home and End to the first and last day of the week, blank and hidden cells are skipped, and the day stays put at an edge; plus `detailText(day, minutes, state, today)` giving "Today · 14 minutes watched", "Today · Rest day", "Tuesday 12 November · 14 minutes watched", "· 1 minute watched", "· Rest day".
- [X] T018 [US3] Implement `moveFocus` and `detailText` in `src/lib/hours/rhythm.ts` (pure, no DOM) to pass T017.
- [X] T019 [P] [US3] Extend `tests/unit/hours/RhythmShell.test.tsx` (selection and keyboard part): on first render today is selected, `aria-pressed="true"` is only on today and the line reads "Today · N minutes watched" (or "Today · Rest day") inside an `aria-live="polite"` element; clicking another day changes the line and the selection; a rest day shows "· Rest day"; this week's column ends at today (no cells after today); changing the range returns the selection to today; exactly one visible day has `tabindex="0"` (the selected day) and the rest `-1`; ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Home and End move focus and the tabindex to the expected day; Enter and Space select; each day's `title` equals its `aria-label` (hover text).
- [X] T020 [US3] Extend `src/components/roadmap/RhythmShell.tsx`: delegated `onClick` and `onKeyDown` on the wrapper for `[data-day]` buttons, `selectedDay` state (initially today, reset to today when the range changes), the detail line below the days, roving tabindex applied in an effect (after hydration and after every range or selection change, over the visible layout's non-blank days only), focus moved with `.focus()` after an arrow key, using `moveFocus` and `detailText` from `rhythm.ts`.

**Checkpoint**: T019 passes; hover (native `title`) shows date and minutes.

---

## Phase 6: User Story 4 - A summary for the period (P2)

**Goal**: "34 days, 11h 20m in this period" for the chosen range.

**Independent Test**: choose 1 month with known data; count and total match the visible days exactly.

- [X] T021 [P] [US4] Add failing tests to `tests/unit/hours/rhythm.test.ts` for `summarize`: per range (each the last N days ending today, today included), `watchedDays` counts watched days with `0 <= ago < days`; `totalMinutes` is the sum of those days' minutes (added time included); days before the range start are excluded; an empty period gives 0 and 0; for all four ranges the total equals the sum over the days drawn for that range (1 week included); `formatSummary` gives "34 days, 11h 20m in this period", "1 day, 0h 5m in this period", "0 days, 0h 0m in this period" (`X = floor(total / 60)`, `Y = total % 60`, as in the design).
- [X] T022 [US4] Implement `summarize` (stored on `Rhythm.summaries`) and `formatSummary` in `src/lib/hours/rhythm.ts`.
- [X] T023 [US4] Render all four summaries in `src/components/roadmap/RhythmGrid.tsx` next to the key (only the one for `data-range` visible, via CSS in `src/app/globals.css`), and add a test to `tests/unit/hours/RhythmGrid.test.tsx` that the visible summary follows `data-range` and matches the days drawn for that range.

---

## Phase 7: User Story 5 - Fits my screen (P2)

**Goal**: seven large tiles for 1 week; grids with the design's cell sizes that scroll sideways inside the card, opened on today.

**Independent Test**: at 360 px, 1 week fits with no sideways scroll; the longer ranges scroll inside their card only, opened on today; the page never scrolls sideways.

- [X] T024 [P] [US5] Add failing tests to `tests/unit/hours/RhythmGrid.test.tsx` and `RhythmShell.test.tsx`: 1 week renders seven tiles, the last seven days ending today, oldest first, each with weekday and minutes; the grid has weekday labels, the newest column last and days before the period start as blank cells; the grid scroll container has `overflow-x: auto` and is scrolled to the end on mount and after every range change (`scrollLeft` set to `scrollWidth`); the card has `min-width: 0`.
- [X] T025 [US5] Style the tiles and grid in `src/components/roadmap/RhythmGrid.tsx` and `src/app/globals.css`: tiles in seven columns of `minmax(0, 1fr)` with 72 px height so seven fit at 360 px; grid cells at the design's fixed sizes (T009), no shrinking; the grid wrapper `overflow-x: auto` inside the card and the card `min-width: 0` so only the wrapper scrolls; visible focus outline and selected-day outline using existing tokens.
- [X] T026 [US5] In `src/components/roadmap/RhythmShell.tsx`, scroll the grid wrapper to the end (today) on mount and whenever the range changes, using an instant jump (no smooth scroll).

---

## Phase 8: Polish and cross-cutting

- [X] T027 [P] Update `tests/unit/hours/brand-copy.test.ts` (or add a case) so the rhythm copy has no streak, missed, lost, lapse or shame wording and no internal level names.
- [X] T028 [P] Check `docs/design/` against the result: shades, cell sizes, the "N days, Xh Ym in this period" copy, the selected-day line and the Less to More key are used as designed, and no marks were added. No design change is expected; if a difference is found, stop and update the design first (constitution VI).
- [X] T029 Run `npm run lint`, `npx tsc --noEmit`, `npx vitest run` and `npm run build`; fix anything they report.
- [ ] T030 Walk through `specs/015-rhythm-ranges/quickstart.md` in a browser at desktop width and 360 px (including grayscale emulation and keyboard only) and report the results.

---

## Dependencies and order

- Phase 1 then Phase 2 (T002, T003 and T006 in parallel, then T004 and T005).
- Phase 3 (US1) needs Phase 2. Phase 4 (US2) needs T010 (the shell wraps the grid). Phase 5 (US3) needs T015. Phase 6 (US4) needs T004 and T010. Phase 7 (US5) needs T010, T015 and T016.
- US4 and US5 are independent of each other; US3 and US4 touch different parts of `rhythm.ts` and can run in parallel after Phase 4.
- Polish last.

## Parallel examples

- Foundational: T002, T003 and T006 together (separate test files), then T004 and T005.
- US1: T007 and T008 together, then T009 to T011.
- After US2: T017 (US3 pure tests), T021 (US4 pure tests) and T024 (US5 tests) in parallel.

## Implementation strategy

- **MVP**: Phases 1 to 3 (shaded days, labels, key, 3 month grid). It already replaces the old yes/no calendar.
- Then US2 (range and remembering), US3 (reading a day), US4 (summary), US5 (fit), each shippable on its own.
- Honest Hours is never touched: only reads change.
