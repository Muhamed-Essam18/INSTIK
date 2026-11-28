# Implementation Plan: Rhythm Ranges and Per-Day Minutes

**Branch**: `015-rhythm-ranges` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/015-rhythm-ranges/spec.md`

## Summary

Replace the 8-week yes/no rhythm on the Roadmap with a minutes-shaded calendar with a "Show" range (1 week, 1 month, 3 months, 6 months).

- **Data**: the rhythm source gains minutes per day. It returns the learner's counted seconds per local day (`WatchSession`, already stored on the learner's local day
  by `splitByLocalDay`) and added minutes per day (`ManualTime`) for up to 182 days back, each a grouped read on the existing `[userId, languageCode, day]` indexes.
  `getRoadmapView` already holds the same rows, so it builds minutes per day from them with no extra query; `getRhythmSource` (also used by Done for today) is
  extended the same way. "Today" and the window start come from `todayIn(timeZone)` and the day helpers in `lib/hours/days.ts`.
- **One pure module** `lib/hours/rhythm.ts` (extended, no streaks) owns: `minutesOf` (whole minutes, rounded down), `stepOf` (rest, under 10, 10 to 19, 20 or more),
  `buildRhythm` (up to 27 Monday-to-Sunday columns ending this week, each day with minutes, step, `ago` and `from`, the smallest range that includes it, or `out`),
  `summarize` (days watched and total time per range) and `moveFocus` (arrow, Home and End navigation over the visible days).
- **Render**: `RhythmGrid` stays a Server Component. It renders both layouts once (7 large tiles for 1 week; the week-column grid for the rest) with every day
  as a real `<button>` carrying its date, minutes and an accessible label, and all four summaries. Which range is visible is a `data-range` attribute on a
  wrapper plus plain CSS, so the server-rendered output is correct for the saved range with no JavaScript, and no flash after hydration.
- **Client**: one small client component, `RhythmShell`, wraps the server-rendered grid as `children`. It owns the "Show" select, the selected day and the
  detail line below the calendar, roving tabindex and arrow keys (through event delegation on `[data-day]` buttons), and saves the range.
- **Remembering**: `User.rhythmRange` (a new nullable column, default means 3 months), saved by a small server action and read by `getRoadmapView`.
  The server already renders the saved range, so no browser copy is needed.

## Technical Context

**Language/Version**: TypeScript (strict), React 19.3, Next.js 16.4.5 (App Router, `cacheComponents: true`); read `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md` and `07-mutating-data.md` before coding (AGENTS.md).

**Primary Dependencies**: existing only (Prisma 7, zod, built-in `Intl`). No new dependency.

**Storage**: PostgreSQL via Prisma. One migration: `User.rhythmRange String?`. Reads `WatchSession` and `ManualTime` (existing `@@index([userId, languageCode, day])`).

**Testing**: Vitest; pure module tested directly; jsdom and Testing Library for the shell (keyboard, selection, range change); an existing-style query test for bucketing.

**Target Platform**: Vercel, desktop and phone web.

**Project Type**: Single Next.js web application.

**Performance Goals**: no added database reads on the Roadmap (rows already loaded); the Done for today read stays one window per table. Rendering about 190 small buttons is fine; no virtualisation.

**Constraints**: honest hours untouched (III); no streaks (II); 44 px targets and contrast 4.5:1 (VI); calm motion and `prefers-reduced-motion`; 1 week fits at 360 px with no sideways scroll; the grids use the design's cell sizes (30, 22, 14 px) and scroll sideways inside their card, opened on today.

**Scale/Scope**: one pure module, one query extension, one migration, one server action, one server component rewrite, one small client component, one CSS block.

## Constitution Check

| Principle | Check | Result |
|---|---|---|
| I. Product source of truth | Hours and rhythm are in `docs/product.md` (screen 6); design is `Progress.dc.html`. | Pass |
| II. Brand behaviours | No streaks, no missed-day or loss wording, calm copy; the "No streaks" note stays. | Pass |
| III. Honest hours | Same rows and rules as Hours; a read only; the counting module is not changed; bucketing and thresholds are in a pure, tested module. | Pass |
| IV/V. Languages, Arabic | Rhythm stays per language; English UI text only. | Pass |
| VI. Design fidelity | Follows the rhythm section of `Progress.dc.html`; tokens only; shades, sizes and summary copy are the design's; no marks added; 44 px targets in 1 week, see Complexity Tracking for the dense grid. | Pass with one justified item |
| VII. Stack discipline | Server Component grid, one small client component; Next docs read first; no new dependency. | Pass |
| VIII. Content in DB | Not involved. | Pass |
| IX. Quality | Tests for bucketing across midnight and time zones, thresholds, summary, keyboard navigation; lint, tsc, build. | Pass |
| X. Privacy and security | Own rows only (query filters by learner id); the action validates input with zod and requires a learner. | Pass |
| XI. Roles | Learner-only read and write through the hours service. | Pass |
| XII/XIII | Not involved. | Pass |

Post-design re-check: unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/015-rhythm-ranges/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── rhythm-ui.md
│   └── rhythm-range-action.md
└── tasks.md             # created by /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # User.rhythmRange String?
└── migrations/<ts>_rhythm_range/         # adds the column

src/lib/hours/
├── rhythm.ts                             # extended: RangeId, RANGES, minutesOf, stepOf, buildRhythm (minutes, steps), summarize, moveFocus, formatDayLabel
├── queries.ts                            # getRhythmSource returns secondsByDay and addedMinutesByDay for a window; getRoadmapView builds the rhythm from rows it has and returns rhythmRange
├── settings-actions.ts                   # + saveRhythmRange (zod enum, requireLearner)
└── service.ts                            # + saveRhythmRange(userId, range)

src/components/roadmap/
├── RhythmGrid.tsx                        # server: both layouts, all summaries, key; wraps in RhythmShell
├── RhythmShell.tsx                       # client: Show select, selected day, detail line, roving tabindex, arrow keys
└── (RoadmapScreen.tsx passes view.rhythm and view.rhythmRange)

src/app/globals.css                       # data-range visibility rules, the four shades and the design's cell sizes

tests/unit/hours/
├── rhythm.test.ts                        # extended: thresholds, steps, summary, ranges, moveFocus
├── rhythm-buckets.test.ts                # minutes per day across midnight, half-hour zones and DST (with splitByLocalDay and the day helpers)
├── RhythmGrid.test.tsx                   # extended: server markup, labels, hidden ranges
├── RhythmShell.test.tsx                  # select, remembered range, selection line, roving tabindex, arrow keys
└── rhythm-range-action.test.ts           # validation and saving
```

**Structure Decision**: extend the existing hours modules and the Roadmap component. The only new files are the client shell, the tests and the migration.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| Day squares in the grids are 30, 22 and 14 px, below the 44 px target | Up to 27 week columns cannot all be 44 px | `Progress.dc.html` sets these exact sizes (30 px for 1 month, 22 px for 3 months, 14 px for 6 months, with 4 to 6 px gaps). 1 week uses large tiles (72 px tall in the design). The grid scrolls sideways inside its card, opened on today, and every day also works by keyboard and shows its minutes in the line below |
| Both layouts and all four summaries rendered, hidden by CSS | Keeps the grid server-rendered and the range switch instant, with no server round trip | Re-fetching per range or rendering the grid on the client would move the grid out of the server and add a spinner to a view change |
