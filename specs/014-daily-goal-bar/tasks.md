---
description: "Task list for Daily goal bar"
---

# Tasks: Daily goal bar

**Input**: Design documents in `/specs/014-daily-goal-bar/` (plan.md, spec.md, research.md, data-model.md, contracts/goal-bar.md, quickstart.md)

**Prerequisites**: Specs 1 to 13 applied. No migration. Designs: `docs/design/NavDesktop.dc.html` (the Hours card) and `docs/design/NavPhone.dc.html` (the "Today · 12 of 20 min" strip). Read both before T008.

**Tests**: Included (constitution IX; the user asked for tests of the minutes calculation, reaching the goal, the midnight reset, and nothing when signed out). Tests live in `tests/unit/hours/`. jsdom cannot lay out CSS, so sizes and colours are asserted through classes and checked in a real browser at 375 px and 1280 px (Final Phase).

**Organization**: By user story in priority order. The pure rules, the read and the store extension are Foundational because every story uses them.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 see today's progress, US2 live updates, US3 reaching the goal, US4 midnight reset and no guilt
- Before writing Next.js code read the relevant guides in `node_modules/next/dist/docs/01-app/` (server and client components, `Suspense` with `cacheComponents`), as `AGENTS.md` requires.
- Colours, sizes and spacing come from Tailwind tokens (`docs/design-tokens.json`). No red, no warning styling anywhere in the bar. The bar is not a control, so the 44 px rule does not apply to it.
- Honest hours are untouched: do not change how seconds are accepted, counted or totalled (FR-013). The only change to the heartbeat answer is one added field.
- Files in this repository use CRLF line endings; keep them when editing existing files.

## Phase 1: Setup

- [X] T001 Read the Next.js guides listed above and note anything that differs from habit at the top of `specs/014-daily-goal-bar/research.md` under a short "Next.js notes" heading (for example how a server component passes plain data to a client component under `cacheComponents`).

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the pure rules, the server read, the store extension and the heartbeat's day.

- [X] T002 [P] Write `src/lib/hours/goal-bar.ts` exactly as in `contracts/goal-bar.md`: `goalProgress({ seconds, minutesPerDay })` returning `{ minutes, goal, fraction, done, text, speech }` (minutes `floor(seconds / 60)` and never above the goal; `fraction = min(1, seconds / (goal * 60))`, 0 for negative or non-finite seconds; `done = seconds >= goal * 60`; a missing or non-positive goal uses `DEFAULT_MINUTES` from `src/lib/learner/profile-rules.ts`; `text` is "12 of 20 min" or "20 of 20 min · done for today"; `speech` is "12 of 20 minutes" or "20 of 20 minutes, done for today") and `goalForDay(entry, nowDay)` (the entry's seconds, or 0 when `entry.day !== nowDay` or the entry is undefined).
- [X] T003 [P] Write tests `tests/unit/hours/goal-bar.test.ts` from the "Tests required" list in `contracts/goal-bar.md`: 0 minutes, partial (12 of 20), exactly the goal, past the goal (stays "20 of 20 min · done for today", fill 1, never "25 of 20"), under a minute (0 minutes but a fill above 0), a missing or non-positive goal, negative and NaN seconds; `goalForDay` for today, yesterday and undefined.
- [X] T004 [P] In `src/lib/hours/queries.ts` add `getDailyGoals(userId, nowMs = Date.now())` returning `{ timeZone, today, goals }`: `timeZone` from `getTimeZone`, `today` from `todayIn(timeZone, nowMs)`, and `goals` as `Record<languageCode, { minutesPerDay: number; todaySeconds: number }>` for every `LearnerLanguage` row of the learner (`minutesPerDay` from the profile) with `todaySeconds` the sum of `WatchSession.seconds` for `day = dayToDate(today)` per language (one grouped query; use the existing `todaySeconds` rule, never `ManualTime`). Every query filters by `userId`. Add `tests/unit/hours/daily-goals.test.ts` with the same fake-database approach as the existing queries tests (look at how `tests/unit/hours/` and `LibraryProgress.test.tsx` fake `db`): minutes from the profile, today's seconds from rows, yesterday's rows ignored, added time ignored, another learner's rows ignored, a learner with no profile gets no entry, an unset zone falls back to UTC, and a late-evening time near local midnight lands on the learner's own day.
- [X] T005 [P] In `src/lib/hours/store.ts` extend `hoursStore` with a today map `{ [languageCode]: { day, seconds } }`: `setToday(code, day, seconds)` (bumps the shared `version` and notifies), `seedToday(goals, day, seededAtVersion = version)` (writes `{ day, seconds }` per language, never lowers a newer write: skip when the version moved, and keep a stored value with the same day and more seconds), `getTodaySnapshot()` and `getTodayServerSnapshot()` (a frozen empty object), and clear the map in `reset()`. Totals behaviour stays exactly as it is. Add cases to `tests/unit/hours/store.test.ts`: set and read, seed fills, an older seed does not lower a newer heartbeat, a new day replaces an old one, `reset` clears, listeners are notified.
- [X] T006 In `src/lib/hours/actions.ts` add `today: string` to the success answer of `recordHeartbeat` (`HeartbeatActionResult`), filled with the local day the service used to place the interval (read it from `src/lib/hours/service.ts` where `todaySeconds` is computed; add `today` to the service's result there and to the type, changing nothing else). Update the existing heartbeat tests that compare the whole answer (`tests/unit/hours/heartbeat.test.ts`, `heartbeat-counting.test.ts`, `WatchCounter.test.tsx`, `endOfVideo.test.tsx`) only where they need the new field; counting expectations must not change.
- [X] T007 In `src/hooks/useWatchCounter.ts`, right after `hoursStore.set(languageCode, result.totalSeconds)`, add `hoursStore.setToday(languageCode, result.today, result.todaySeconds)`. Add a case to `tests/unit/hours/WatchCounter.test.tsx`: an accepted heartbeat writes both the total and today's seconds with the day; a refused one writes neither.

**Checkpoint**: rules, read, store and heartbeat day exist; stories can start.

---

## Phase 3: User Story 1 - See today's progress at a glance (Priority: P1) 🎯 MVP

**Goal**: signed-in learners see "Today", "12 of 20 min" and a bar in the sidebar Hours card and under the phone top bar; signed-out visitors see nothing.

**Independent Test**: quickstart steps 1, 2, 7 and 8.

- [X] T008 [US1] Write `src/components/shell/DailyGoalBar.tsx` (client) per `contracts/goal-bar.md`: props `variant: "card" | "strip"`, `defaultSlug`, `languages` (as `HoursLanguages`), `initialGoals` (`Record<code, { minutesPerDay; todaySeconds }>`), `today` (the server's day) and `timeZone`. Use `useHoursView` for the language, seed the store with `hoursStore.seedToday(...)` in an effect (same pattern as the totals), read `hoursStore.getTodaySnapshot` with `useSyncExternalStore`, and compute the shown seconds from the store entry or the seeded server value. Layout: a row with "Today" (semibold) left and the progress words right (`text-caption text-slate`), then an 8 px (`h-2`) rounded track on `bg-coral-tint` with a `bg-coral` fill whose width is `fraction * 100%` and a `motion-safe:transition-[width]`. The track is `role="progressbar"` with `aria-label="Today"`, `aria-valuemin={0}`, `aria-valuemax={goal}`, `aria-valuenow={minutes}` and `aria-valuetext={speech}`. The strip variant sits on `bg-paper` with `px-space-4 py-2.5`; the card variant has no padding of its own (it sits inside the cream card). Render nothing when the current language has no goal entry. No red, no icons, no streak words.
- [X] T009 [US1] Replace the stub in `src/components/shell/GoalSlot.tsx` with an async server component `GoalSlot({ defaultSlug, variant })`: call `getLearner()` and return `null` with no query when signed out; otherwise `getDailyGoals(learner.id)` and render `DailyGoalBar` with its props (the `languages` choices as in `HoursPillSlot.tsx`). Keep the doc comment in the voice of the other slots.
- [X] T010 [US1] Wire the card: in `src/components/shell/HoursPillSlot.tsx` pass `goal={<GoalSlot defaultSlug={defaultSlug} variant="card" />}` to `HoursCard` inside its own `Suspense` with no fallback (the card already returns `null` for signed-out visitors, so the bar is never reached for them); update the doc comment in `src/components/shell/HoursCard.tsx` ("a later spec" becomes "the daily goal bar").
- [X] T011 [US1] Wire the phone strip: in `src/components/shell/AppNav.tsx` replace the bare `<GoalSlot />` under the top bar with `<Suspense fallback={null}><GoalSlot defaultSlug={slug} variant="strip" /></Suspense>`, inside the `lg:hidden` header so it shows only on phones; keep the header sticky.
- [X] T012 [P] [US1] Write `tests/unit/hours/DailyGoalBar.test.tsx` (follow `tests/unit/HoursCard.test.tsx` for the `next/navigation` helper): "Today" and "12 of 20 min" for 720 seconds with a goal of 20; 0 of 20 min with an empty fill; the fill width is 60% for the card and for the strip; the other language's goal when the path is another language; nothing when the language has no goal entry; the progressbar has role, label "Today", min 0, max 20, now 12 and the spoken text "12 of 20 minutes"; the visible words are present (the fill is not the only carrier).
- [X] T013 [P] [US1] Write `tests/unit/hours/goal-slot.test.tsx` (mock `@/lib/session` and `@/lib/hours/queries` as `HoursCard.test.tsx` does): `GoalSlot` returns nothing and never calls `getDailyGoals` when signed out; renders the bar for a signed-in learner; `HoursCardSlot` still renders nothing when signed out. Add an `AppNav` case to `tests/unit/AppNav.test.tsx` checking the strip lives inside the phone-only header (`lg:hidden`) and the card inside the sidebar.

**Checkpoint**: the bar shows the right numbers on both layouts for signed-in learners and never for signed-out visitors. This is the MVP.

---

## Phase 4: User Story 2 - The bar moves while I watch (Priority: P1)

**Goal**: the bar fills without a reload from the same heartbeat that moves the Hours pill, and never when paused or hidden.

**Independent Test**: quickstart steps 3 and 4.

- [X] T014 [US2] Make sure `DailyGoalBar` reacts to store writes: a `setToday` from the counter changes the words, the fill and `aria-valuenow`/`aria-valuetext` at once, and an older `seedToday` (a stale server render) never lowers them. Fix `src/components/shell/DailyGoalBar.tsx` if T008 did not already satisfy this.
- [X] T015 [P] [US2] Add live-update cases to `tests/unit/hours/DailyGoalBar.test.tsx`: render the bar and the `HoursCard` together, call `hoursStore.set("arz", total)` and `hoursStore.setToday("arz", today, seconds)` inside `act`, and assert both the pill and the bar changed with no remount; a stale `seedToday` (older version) leaves the newer value; the bar reads the same seconds the counter wrote.
- [X] T016 [P] [US2] Add `tests/unit/hours/goal-bar-agreement.test.ts`: for several rows (some today, some yesterday, one added entry) the bar's minutes from `goalProgress` over `getDailyGoals` equal `todaySeconds / 60` floored from `getLanguageHours` for the same learner, language and instant (SC-003); added time never changes the bar.

**Checkpoint**: the pill and the bar move together and always agree with Hours and Done for today.

---

## Phase 5: User Story 3 - Reaching the goal feels calm (Priority: P2)

**Goal**: at the goal the bar is full and says "20 of 20 min · done for today"; watching on keeps Hours growing and the bar stays full.

**Independent Test**: quickstart step 5.

- [X] T017 [US3] In `src/components/shell/DailyGoalBar.tsx` render the done state from `goalProgress`: the words "20 of 20 min · done for today", the fill at 100%, `aria-valuenow` equal to the goal and `aria-valuetext` "20 of 20 minutes, done for today". The done state uses the same colours (no green flash, no confetti, no icon). Verify the words do not wrap badly in the 256 px sidebar card and on a 375 px phone strip (shorten nothing; let the row wrap under "Today" if needed).
- [X] T018 [P] [US3] Add cases to `tests/unit/hours/DailyGoalBar.test.tsx`: at exactly the goal; past the goal (25 minutes watched shows "20 of 20 min · done for today", fill 100%, `aria-valuenow` 20); one second before the goal is not done; the done state has no red or warning class (assert no `text-coral-text` or `bg-red`/`text-red` classes and no element with `role="alert"`); watching on through the store keeps the words unchanged while `hoursStore.set` still raises the pill's total.

**Checkpoint**: reaching and passing the goal is calm and honest.

---

## Phase 6: User Story 4 - A fresh start each day, with no guilt (Priority: P2)

**Goal**: at local midnight the bar starts again from zero with no message; a changed goal is used; nothing about a missed day.

**Independent Test**: quickstart steps 6 and 7.

- [X] T019 [US4] In `src/components/shell/DailyGoalBar.tsx` add the midnight reset: a small hook (in the same file or `src/hooks/useLocalDay.ts`) that returns the current local day in the learner's `timeZone` via `todayIn` from `src/lib/hours/days.ts`, re-checked every 30 seconds and on `visibilitychange`, and use `goalForDay(entry, nowDay)` so a stored value from an earlier day reads as zero. Clear the interval on unmount. Write nothing and show nothing about the old day.
- [X] T020 [P] [US4] Write `tests/unit/hours/goal-midnight.test.tsx` with `vi.useFakeTimers` and `vi.setSystemTime`: a bar showing 15 of 20 at 23:59 local reads "0 of 20 min" after the clock passes local midnight and the 30 second check runs, in a zone different from UTC (for example `Africa/Cairo` and `Pacific/Auckland`) and near its midnight (not UTC's); a value written after midnight shows from zero; switching back to a visible tab re-checks at once; no text about yesterday or a missed day appears; the interval is cleared on unmount.
- [X] T021 [P] [US4] Add to `tests/unit/hours/daily-goals.test.ts` and `goal-bar.test.ts`: changing `minutesPerDay` changes the goal on the next read (30 shows "n of 30 min"), and a learner with several languages gets each language's own goal and today's seconds.
- [X] T022 [P] [US4] Add `tests/unit/hours/goal-bar-brand.test.ts` in the style of `tests/unit/hours/brand-copy.test.ts`: the bar's source and its rendered text contain no streak, "missed", "lost", "behind", "warning" or exclamation words, and no red colour classes (constitution II).

**Checkpoint**: the day resets calmly and the goal always follows the setting.

---

## Final Phase: Polish and cross-cutting

- [X] T023 [P] Confirm `docs/product.md` still matches what was built (Done for today and the Hours card) and add one sentence about the daily goal bar under screen 6 or the navigation section if it is not mentioned; no change to `docs/design/README.md` is needed because the bar follows the approved navigation designs.
- [X] T024 Run `npx eslint .`, `npx tsc --noEmit` (run `npx next typegen` first if `.next/dev/types` is stale) and `npx vitest run`; fix everything. Confirm the existing Hours, heartbeat, Done for today and navigation tests still pass unchanged apart from the added `today` field.
- [X] T025 Run `npm run build` and fix any prerender error (the slots read the session behind `Suspense`; the Library and the host pages must still prerender).
- [ ] T026 Browser check at 375 px and 1280 px following `quickstart.md` steps 1 to 9 (signed in and signed out, watching with the tab visible then hidden, the done state, the midnight change, two languages, reduced motion). Restart the dev server first if the Prisma client is stale. Resizing the window does not change the viewport in this setup; use same-origin iframes of fixed width, as in specs 012 and 013.
- [X] T027 Tick every box in this file, then tell the user what was verified and what was not (for example the browser check, or a missing signed-in session in the environment). Do not commit unless asked.

---

## Dependencies and order

- Setup (T001) then Foundational (T002 to T007). T002 to T005 are independent of each other; T006 needs a look at `service.ts`; T007 needs T005 and T006.
- **US1** needs Foundational (T008 needs T002, T004, T005; T009 needs T004 and T008; T010 and T011 need T009).
- **US2** needs US1 (it exercises the component with the store). **US3** and **US4** need US1's component and can run in either order; both edit `DailyGoalBar.tsx`, so do them one after the other.
- Suggested order: Foundational, US1 (ships a visible result), US2, US3, US4, Polish.

## Parallel examples

- Foundational: T002, T003, T004 and T005 together (different files).
- US1: T012 and T013 together once T008 to T011 exist.
- US2: T015 and T016 together.
- US4: T020, T021 and T022 together after T019.

## Implementation strategy

1. **MVP**: Foundational plus US1. A signed-in learner sees the right "Today, n of G min" on both layouts, and a signed-out visitor sees nothing. Stop and check quickstart steps 1, 2, 7 and 8.
2. Add US2 so the bar moves with the pill, then US3 for the calm done state, then US4 for midnight and the no-guilt checks.
3. Polish last. After each phase run the tests of that phase and the earlier ones.
