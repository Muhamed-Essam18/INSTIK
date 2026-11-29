# Contract: Daily goal bar (UI and data)

## Pure functions (`src/lib/hours/goal-bar.ts`)

```ts
goalProgress({ seconds: number, minutesPerDay: number }): {
  minutes: number;      // floor(seconds / 60), never above the goal
  goal: number;         // minutesPerDay (falls back to the default goal when missing or not positive)
  fraction: number;     // min(1, seconds / (goal * 60)), 0 for negative or non-finite seconds
  done: boolean;        // seconds >= goal * 60
  text: string;         // "12 of 20 min"  or  "20 of 20 min · done for today"
  speech: string;       // "12 of 20 minutes"  or  "20 of 20 minutes, done for today"
}
goalForDay(entry: { day: string; seconds: number } | undefined, nowDay: string): number
```

## Server read (`getDailyGoals(userId, nowMs?)`)

`{ timeZone, today, goals: { [languageCode]: { minutesPerDay, todaySeconds } } }`. Filters every query by the learner's id. No other learner's data.

## Heartbeat answer (additive)

`recordHeartbeat` success gains `today: string` (the local day the interval was placed on). Existing fields keep their meaning.

## Store additions (`hoursStore`)

`setToday(code, day, seconds)`, `seedToday(goals, day)` (never lowers a newer write), `getTodaySnapshot()`. Listeners and the write counter are shared with the totals.

## The component

`<DailyGoalBar variant="card" | "strip" defaultSlug languages initialGoals timeZone />` (client).

- Layout (both): a row with "Today" (semibold) on the left and the progress words on the right (`text-caption`, `slate`), then an 8 px track on `coral-tint`
  with a `coral` fill (`NavDesktop.dc.html`, `NavPhone.dc.html`). The strip variant sits on `paper` with `px-space-4 py-2.5` under the top bar; the card variant
  sits inside the cream Hours card under the ring row.
- The track: `role="progressbar"`, `aria-label="Today"`, `aria-valuemin={0}`, `aria-valuemax={goal}`, `aria-valuenow={minutes}`, `aria-valuetext={speech}`.
- Colours only from tokens; no red, no warning icon, no streak words. Fill width changes with a `motion-safe` transition.
- Fixed height, so a changing number never shifts the layout.
- Renders nothing when the learner has no profile for the current language.

## The slots

- `GoalSlot` (server, `variant`): no learner means `null` and no query. Otherwise reads `getDailyGoals` and renders `DailyGoalBar`.
- `HoursCardSlot` passes the card variant as the `goal` of `HoursCard`; `AppNav` renders the strip in the phone header behind `Suspense` with no fallback.

## Tests required

- `goalProgress`: 0, partial (12 of 20), exactly the goal, past the goal (stays "20 of 20 ... done for today", fill 1), less than a minute (0 minutes, fill above 0), a missing or non-positive goal (default), negative or NaN seconds.
- `goalForDay`: today's entry, yesterday's entry reads 0, undefined reads 0.
- Midnight (fake timers): a bar showing 15 of 20 reads 0 of 20 after the local day changes, in a zone different from UTC and near its midnight.
- Live: a heartbeat written to the store moves the bar without a reload, the same write moves the Hours pill, and an older seed does not lower it.
- Signed out: `GoalSlot` and `HoursCardSlot` render nothing and run no hours query.
- Accessibility: the progressbar has the role, label, min, max, now and text; the visible words are present; no element uses a red or warning class.
- Heartbeat: the answer includes `today`, and counting results are otherwise unchanged (existing heartbeat tests still pass).
