# Data Model: Daily Goal Bar

No schema change and no migration. The bar is a view over existing data.

## Read (server)

`getDailyGoals(userId, nowMs)` returns:

| Field | Type | Source |
|---|---|---|
| timeZone | string (IANA) | `User.timeZone`, else "UTC" (`getTimeZone`) |
| today | "YYYY-MM-DD" | `todayIn(timeZone, nowMs)` |
| goals | `Record<languageCode, { minutesPerDay: number; todaySeconds: number }>` | `LearnerLanguage.minutesPerDay` (the profile) and the sum of `WatchSession.seconds` for `day = today` per language |

Only languages the learner has a profile in appear. `ManualTime` (added time) is not read.

## Client store (extends `hoursStore`)

| Field | Type | Rule |
|---|---|---|
| today | `Record<languageCode, { day: string; seconds: number }>` | Written by the heartbeat (`day` from the server's answer) and seeded from `getDailyGoals`. A seed from an older render never lowers a newer write (same version counter as the totals). |

## Derived (pure, `lib/hours/goal-bar.ts`)

| Name | Meaning |
|---|---|
| `goalForDay(entry, nowDay)` | the entry's seconds, or 0 when its `day` is not `nowDay` (the midnight reset) |
| `goalProgress({ seconds, minutesPerDay })` | `{ minutes, goal, fraction, done, text, speech }`: whole minutes (rounded down, never above the goal), fill 0 to 1, done flag, visible words and spoken words |

## What is never stored

The fill, the minutes shown and the done flag: all worked out on read from the rows and the goal.

## State

```text
no minutes today --watch--> n of G min --reach G--> G of G min · done for today --watch more--> unchanged (Hours still grows)
any state --local midnight--> 0 of G min
```
