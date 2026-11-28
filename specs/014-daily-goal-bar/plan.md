# Implementation Plan: Daily Goal Bar

**Branch**: `014-daily-goal-bar` | **Date**: 2026-11-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/014-daily-goal-bar/spec.md`

## Summary

Fill the reserved `GoalSlot` (spec 12 left it in two places: inside the sidebar Hours card and under the phone top bar) with a `DailyGoalBar`:
"Today", "12 of 20 min" and a calm progress bar. There is no new counter and no new table.

- **Where today's minutes come from**: the existing honest-hours rows (`WatchSession`, one row per language, video and local day), through the
  same `todaySeconds` and day bucketing (`todayIn(learner time zone)`) that `getLanguageHours` and Done for today already use. A new read,
  `getDailyGoals(userId)`, returns for every language the learner has a profile in: the goal (`minutesPerDay`), today's counted seconds and
  today's day string, all from those rows. Added time (`ManualTime`) is not read, so it never moves the bar (as Done for today already does).
- **Live updates**: the watch counter already writes the newest total to `hoursStore` after every accepted heartbeat, and the heartbeat answer already
  carries `todaySeconds`. The store gains a small "today" map next to the totals (same listeners, same version counter, same "an older server
  render never lowers a newer heartbeat" rule). The pill and the bar read the same store and are written by the same line in the counter, so
  they cannot disagree.
- **Midnight**: each stored today value carries the local day it belongs to. The bar compares it with the current local day in the learner's
  time zone (re-checked every 30 seconds and on tab focus), and a value from an earlier day reads as zero. Nothing is deleted or shown about the
  missed day.
- **Signed out**: the slots read the session first and return nothing, with no data query, exactly like `HoursCardSlot` and `HoursPillSlot`.

Findings that shaped the plan (all checked in the code):

- `GoalSlot` is a stub returning `null`; it is used in `AppNav` (phone header) and passed as `goal` to `HoursCard` by `HoursCardSlot`.
- `recordHeartbeat` already returns `{ totalSeconds, todaySeconds }` and the counter only stores `totalSeconds`. The only addition is the
  server's `today` day string in the answer (read-only; counting is untouched, FR-013).
- `todaySeconds()` in `lib/hours/totals.ts` already ignores added time, and `getTimeZone` falls back to UTC when no zone is stored; reuse both.
- `shouldShowDone` / `blocksReached` handle goal-sized "blocks" for Done for today after the goal; the bar caps at one block and never shows "25 of 20".
- `useHoursView` already derives the language from the URL (else the default) and seeds the store; the bar reuses it so the card and the bar
  always agree on language.

## Technical Context

**Language/Version**: TypeScript (strict), React 19.3, Next.js 16.4.5 (App Router, `cacheComponents: true`)

**Primary Dependencies**: existing only (Prisma 7, built-in `Intl`). No new dependency.

**Storage**: none new. Reads `LearnerLanguage.minutesPerDay`, `User.timeZone` and `WatchSession` rows.

**Testing**: Vitest (jsdom for components, fake timers for midnight). Pure rules tested directly; the store and bar tested together with the pill.

**Target Platform**: Vercel, desktop and phone web.

**Project Type**: Single Next.js web application.

**Performance Goals**: one extra grouped query per page render of the navigation for signed-in learners (two small reads: profiles with
minutes, and today's summed seconds per language); no work for signed-out visitors; the bar adds no layout shift (fixed-height track).

**Constraints**: honest hours untouched (III); no streak, guilt or alarm styling (II); 44 px rule applies to controls only, the bar is not a
control; reduced-motion respected; fill is never the only carrier of the numbers.

**Scale/Scope**: one small component, one read, one store extension, one extra field in a server answer.

## Constitution Check

| Principle | Check | Result |
|---|---|---|
| I. Product source of truth | `docs/product.md` already lists Hours, the rhythm and Done for today; the design files `NavDesktop.dc.html` and `NavPhone.dc.html` show the bar. | Pass |
| II. Brand behaviours | No streaks, no guilt, no red; a missed day shows nothing; "done for today" wording is calm. | Pass |
| III. Honest hours | Same rows, same rules; a read only. The counting code is not changed. | Pass |
| IV/V. Languages, Arabic | English interface text only. | Pass |
| VI. Design fidelity | Follows the two navigation designs (Today label, "12 of 20 min", 8 px track on `coral-tint`, `coral` fill). | Pass |
| VII. Stack discipline | No new dependency; Server Components read, one small client component draws. | Pass |
| VIII. Review-gated publishing | Not involved. | Pass |
| IX. Quality | Tests for minutes, reaching the goal, midnight, signed out, live sync with the pill; lint, tsc, build. | Pass |
| X. Privacy and security | Reads only the signed-in learner's own rows; nothing for signed-out visitors. | Pass |
| XI. Roles | Learner-only read through the existing hours queries (every query filters by the learner id). | Pass |
| XII/XIII | Not involved. | Pass |

Post-design re-check: unchanged. No violations.

## Project Structure

### Documentation (this feature)

```text
specs/014-daily-goal-bar/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── goal-bar.md
└── tasks.md             # created by /speckit-tasks
```

### Source Code (repository root)

```text
src/lib/hours/
├── goal-bar.ts          # pure: goalProgress (minutes, fill, done), goalForDay (stale day reads as zero)
├── queries.ts           # + getDailyGoals(userId, nowMs): per language { minutesPerDay, todaySeconds, today } and the zone
├── store.ts             # + today map: seedToday, setToday, getTodaySnapshot (same listeners and version)
└── actions.ts           # recordHeartbeat answer gains `today` (the server's local day); nothing else changes

src/hooks/useWatchCounter.ts                 # one added line: hoursStore.setToday(languageCode, result.today, result.todaySeconds)
src/components/shell/
├── DailyGoalBar.tsx     # client: role="progressbar", "Today", "12 of 20 min", fill; two layouts (card, strip)
├── GoalSlot.tsx         # server: signed-in learner only; renders DailyGoalBar (variant card or strip), else nothing
├── HoursPillSlot.tsx    # HoursCardSlot passes <GoalSlot variant="card"/> data
└── AppNav.tsx           # phone header renders the strip variant behind Suspense

tests/unit/hours/        # goal-bar.test.ts, DailyGoalBar.test.tsx, goal-bar-store.test.ts, goal-slot.test.tsx (signed out)
```

**Structure Decision**: extend the existing hours modules; no new service. The bar is a view over rows the honest-hours service already owns.

## Complexity Tracking

No constitution violations to justify.
