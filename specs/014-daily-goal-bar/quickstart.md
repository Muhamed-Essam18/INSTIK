# Quickstart: validating the daily goal bar

Prerequisites: `npm install`, a development database with migrations applied, a learner account with a profile (goal 20 minutes) and at least one video
that plays. No new settings. No migration for this spec.

## Automated

```text
npx vitest run tests/unit/hours
npm run lint
npx tsc --noEmit
npm run build
```

Expected: all pass, including the existing heartbeat and Hours tests (counting is unchanged).

## By hand (375 and 1280 px)

1. **Signed in, nothing watched**: the sidebar Hours card (1280) and the strip under the top bar (375) show "Today" and "0 of 20 min" with an empty track. (US1)
2. **Signed out**: no bar on any page, desktop or phone. (FR-010)
3. **Watch**: play a video with the tab visible. Within about 30 seconds the minutes and the fill move without a reload, and the Hours pill moves with them. Pause, or
   switch tabs: neither moves. (US2)
4. **Agreement**: open the Roadmap and Done for today: "today's minutes" equals the bar. (SC-003)
5. **Reach the goal**: set the goal to 5 minutes in Roadmap settings (or watch to 20). The bar fills and reads "5 of 5 min · done for today"; keep watching: Hours grows, the bar stays full. (US3)
6. **Midnight**: change the device clock past local midnight, or the stored time zone, and wait up to 30 seconds or switch tabs back: "0 of 20 min", no message about yesterday. (US4)
7. **Change the goal**: set 30 minutes: the bar shows "n of 30 min" after the next page load. (FR-003)
8. **Two languages**: switch to another language: its own goal and today's minutes. (FR-012)
9. **Screen reader and motion**: the bar reads as "Today, 12 of 20 minutes"; with reduced motion the fill changes without animation. (FR-011)

## Done when

Every step behaves as written and `docs/design/README.md` needs no new entry (the bar follows the approved navigation designs).
