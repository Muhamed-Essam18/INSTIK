# Research: Daily Goal Bar

## Next.js notes (T001)

- A server component (`GoalSlot`) reads the session and the database and passes only plain data (goals, day, time zone) to the client `DailyGoalBar`; no functions or Dates cross.
- Under `cacheComponents` the slots that read the session sit behind `Suspense` (with no fallback, so nothing jumps), like `HoursCardSlot` and `HoursPillSlot`.
- Client hooks that read `Date.now()` run in effects, never during render, so the server and first client render agree (the server's day is the first value).

No `NEEDS CLARIFICATION` remained after the spec. These are the decisions the plan rests on.

## R1. Where today's minutes come from

**Decision**: read the existing `WatchSession` rows for the learner's local day, through the same `todayIn(timeZone, now)` and `todaySeconds` used by
`getLanguageHours` (Roadmap, Done for today). New read `getDailyGoals(userId, nowMs)` in `lib/hours/queries.ts`: the learner's zone, their
`LearnerLanguage` rows (`minutesPerDay`), and one grouped sum of `seconds` per language for `day = today`.
**Why**: the user asked for no new counter; one source makes SC-003 (bar equals Hours and Done for today) true by construction.
**Alternatives**: a stored daily total (a second truth that could drift); computing in the browser from heartbeats alone (wrong after a reload or on another device).

## R2. Live updates through the existing store

**Decision**: extend `hoursStore` with a "today" map `{ [languageCode]: { day, seconds } }` and `setToday`, `seedToday`, `getTodaySnapshot`. The watch counter
already calls `hoursStore.set(languageCode, result.totalSeconds)` after every accepted heartbeat; it also calls `setToday(languageCode, result.today,
result.todaySeconds)`. The pill (totals) and the bar (today) are written in the same place from the same server answer.
**Why**: "the pill and the bar never disagree" (user input, FR-006). Seeding follows the existing rule: a render older than the latest write never lowers it.
**Alternatives**: a second store (two truths, two subscription paths); polling the server (slower, extra load).

## R3. The heartbeat answer carries the day

**Decision**: `recordHeartbeat` returns `today` (the "YYYY-MM-DD" it used to place the interval, in the learner's zone) next to `todaySeconds`. This is
additive; acceptance, counting and the chime are untouched (FR-013).
**Why**: the bar must know which day a number belongs to so a number from yesterday reads as zero after midnight. Using the server's own day avoids a
mismatch between the browser clock and the stored zone.
**Alternatives**: assuming the heartbeat is always "today" (wrong across midnight with a tab left open); recomputing the day in the browser from the stored zone (needs the zone and gives a second place that decides days).

## R4. The midnight reset

**Decision**: the bar gets the learner's time zone from the server (one string). A `useNowDay(timeZone)` tick (every 30 seconds, and on `visibilitychange`)
computes the current local day with `todayIn`. `goalForDay(entry, nowDay)` returns zero seconds when `entry.day !== nowDay`. Nothing is written or shown
about the old day. The next heartbeat writes a value for the new day.
**Why**: pure, testable with fake timers, and it shows zero at local midnight even if the tab stays open without watching (SC-005).
**Alternatives**: a `setTimeout` to the exact midnight (brittle with DST and sleeping laptops); relying on a reload.

## R5. Words, fill and the done state

**Decision**: `goalProgress({ seconds, minutesPerDay })` gives whole minutes (rounded down) capped at the goal for display, `fraction = min(1, seconds / (goal * 60))`
(exact, so the bar moves smoothly), and `done = seconds >= goal * 60`. Text: "12 of 20 min"; when done "20 of 20 min · done for today". Watching past the goal changes nothing visible.
**Why**: matches FR-007 and the existing Done for today behaviour (which uses goal-sized blocks only for its own screen).
**Alternatives**: showing "25 of 20" (contradicts the calm "done" message).

## R6. Accessibility

**Decision**: the track is `role="progressbar"` with `aria-label="Today"`, `aria-valuemin=0`, `aria-valuemax=<goal minutes>`, `aria-valuenow=<whole minutes, capped>` and
`aria-valuetext="12 of 20 minutes"` (or "20 of 20 minutes, done for today"). The visible words sit beside it, so the fill is never the only carrier. Fill transitions
only when motion is allowed (`motion-safe`). Contrast: `slate` text on white or `cream` meets 4.5:1 already used in the Hours card.
**Why**: FR-011.

## R7. Which slot shows what, and for whom

**Decision**: `GoalSlot` becomes a server component with a `variant` of `card` or `strip`. It calls `getLearner()`; with no learner it returns `null` before any query.
The card variant is passed into `HoursCard` through `HoursCardSlot` (which already returns `null` for signed-out visitors). The strip variant is rendered
in the phone header under the top bar behind its own `Suspense` (no fallback, so no layout jump). A learner with no profile for the current language gets nothing (edge case).
**Why**: matches the existing slot pattern and keeps signed-out pages free of learner data.

## R8. Language shown

**Decision**: the bar uses `useHoursView`'s language (URL, else default), as the Hours card does, and looks up that language's goal and today value.
**Why**: progress is per language (FR-012) and the card and bar then always agree.
