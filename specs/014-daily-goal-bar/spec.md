# Feature Specification: Daily Goal Bar

**Feature Branch**: `014-daily-goal-bar`

**Created**: 2026-11-27

**Status**: Draft

**Input**: User description: "Daily goal bar. Signed-in learners see a daily goal bar in the sidebar's Hours card (and under the top bar on phones): "Today", "12 of 20 min", and a bar that fills as they watch. The goal is the learner's minutes-per-day setting for the language they're learning. Minutes come from the same honest watch time as Hours, for today in the learner's time zone. It updates while the learner watches, without reloading the page. When the goal is reached the bar shows it calmly ("20 of 20 min · done for today"); watching past the goal still counts toward Hours and the bar stays full. No guilt: no red, no warnings, nothing lost if a day is missed; the bar resets at local midnight. Signed-out visitors don't see the bar. Out of scope: changing how Hours are counted; reminders."

Designs read first: `docs/product.md` (Honest hours, Done for today, Hours and rhythm), `docs/design/NavDesktop.dc.html` (the Hours card in the sidebar) and `docs/design/NavPhone.dc.html` (the "Today · 12 of 20 min" strip under the top bar, a 60% fill on a soft track).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See today's progress at a glance (Priority: P1)

A signed-in learner who is learning a language sees, wherever the app's navigation shows, a small "Today" progress bar: the minutes they have really watched today out of their daily goal, for example "12 of 20 min". On a desktop it sits inside the Hours card in the sidebar; on a phone it is a thin strip under the top bar. The goal is the minutes-per-day number they chose for that language.

**Why this priority**: It is the whole feature. A learner who can see "12 of 20 min" knows how close they are to done without opening another page.

**Independent Test**: Sign in as a learner with a 20-minute goal who has watched 12 honest minutes today. Open the Library on a desktop width and on a phone width. The bar reads "Today" and "12 of 20 min" and is 60% full in both places. Sign out: the bar is gone.

**Acceptance Scenarios**:

1. **Given** a signed-in learner with a 20 minute goal who has watched 12 minutes today, **When** they open any page that shows the navigation, **Then** the sidebar Hours card (desktop) or the strip under the top bar (phone) shows "Today", "12 of 20 min" and a bar filled 60%.
2. **Given** a signed-in learner who has watched nothing today, **When** they open the app, **Then** the bar shows "0 of 20 min" with an empty bar, in a friendly neutral tone.
3. **Given** a signed-out visitor, **When** they open any page, **Then** no daily goal bar is shown anywhere.
4. **Given** a learner with several languages, **When** they move to another language, **Then** the bar shows that language's goal and that language's minutes today.
5. **Given** the bar is shown, **When** a screen reader reads it, **Then** it announces the same words ("Today, 12 of 20 minutes") and the fill is never the only way the number is given.

---

### User Story 2 - The bar moves while I watch (Priority: P1)

While the learner is watching a video, the bar fills without reloading the page, using the same honest watch time that adds to Hours. Pausing, switching to another tab or leaving the video playing in the background does not move it.

**Why this priority**: The bar is only motivating if it responds to what the learner is doing now. It must also never contradict Hours.

**Independent Test**: Start a video with a goal of 20 and 12 minutes done. Watch for a few minutes with the tab visible and see the minutes climb. Pause and switch tabs: the number stops. The number shown always matches the minutes Hours has counted for today.

**Acceptance Scenarios**:

1. **Given** a learner watching a video with the tab visible, **When** honest watch time is added, **Then** the bar's minutes and fill update on screen without a page reload.
2. **Given** a paused video or a hidden tab, **When** time passes, **Then** the bar does not move.
3. **Given** the bar and Hours both count today's watch time, **When** either is compared with the other, **Then** they agree (same source, same rules).

---

### User Story 3 - Reaching the goal feels calm (Priority: P2)

When today's minutes reach the goal, the bar fills and reads "20 of 20 min · done for today". Learners can keep watching: those minutes still count toward Hours, the bar stays full and its words stay calm (it does not show "25 of 20"; it keeps "20 of 20 min · done for today").

**Why this priority**: It rounds off the experience and matches the existing Done for today screen without changing it.

**Independent Test**: With 19 minutes of a 20 minute goal watched, watch two more minutes. The bar reaches 100% and says "20 of 20 min · done for today". Hours keeps counting. The bar does not exceed full and shows no warning or alarm colour.

**Acceptance Scenarios**:

1. **Given** the learner reaches the goal, **When** the bar updates, **Then** it shows "20 of 20 min · done for today" and is completely full.
2. **Given** the goal is reached, **When** the learner keeps watching, **Then** Hours continues to increase as before and the bar stays full with the same words.
3. **Given** the goal is reached, **When** the learner opens the page again, **Then** it still reads done for today until local midnight.

---

### User Story 4 - A fresh start each day, with no guilt (Priority: P2)

At local midnight the bar starts again from zero. Nothing is shown about yesterday, no streaks are lost, no warnings, no red, no "you missed a day" message. A learner who changes their minutes-per-day setting sees the bar use the new goal.

**Why this priority**: Honours the brand rule of no guilt and keeps the bar trustworthy across days and time zones.

**Independent Test**: Watch 15 minutes, then move the clock past local midnight (or change the learner's time zone setting). The bar reads "0 of 20 min". Change the goal to 30 in settings: the bar reads "0 of 30 min".

**Acceptance Scenarios**:

1. **Given** a learner watched yesterday, **When** local midnight passes, **Then** today's bar shows zero minutes and no message about the missed time.
2. **Given** a learner in a time zone different from the server's, **When** they watch near their midnight, **Then** minutes are assigned to their own local day.
3. **Given** a learner who changes their minutes per day, **When** they return to a page with the bar, **Then** the new goal is used for today.

---

### Edge Cases

- **No goal chosen**: a learner who somehow has no minutes-per-day value for the language (older account) sees the bar with the app's usual default goal, the same one the Done for today screen uses.
- **No profile yet for the language** (onboarding not finished): the bar is not shown until a goal exists.
- **Very large goals or tiny goals**: the fill is always between 0 and 100%; minutes show as whole minutes, rounded down.
- **Less than a minute watched**: shows "0 of 20 min" until a full minute has been counted; the fill may still move smoothly with partial minutes but the words say whole minutes.
- **Offline or a failed save**: the bar keeps the last known number and never shows an error or red state; it catches up when watch time is next saved.
- **Two tabs or devices**: the bar follows saved watch time, so a second tab updates to the same number the next time it refreshes its value.
- **Watch time added outside Instik** ("add time outside Instik" on Hours): it is not "real watching" and does not move the bar, as it does not count toward today's minutes on the Done for today screen.
- **Paused or deleted accounts, signed-out visitors**: nothing is shown.
- **Pages with no language** (Settings, Pricing and other pages outside a language): the bar shows for the learner's current language where the navigation shows Hours today, and nowhere else.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A signed-in learner with a profile for the current language MUST see a daily goal bar showing the label "Today", their minutes watched today and their goal in the form "12 of 20 min", and a bar filled in proportion.
- **FR-002**: On desktop widths the bar MUST appear inside the Hours card of the sidebar; on phone widths it MUST appear as a strip directly under the top bar, following `NavDesktop.dc.html` and `NavPhone.dc.html`.
- **FR-003**: The goal MUST be the learner's minutes-per-day setting for the language they are learning, and a change to that setting MUST be reflected the next time the bar is shown.
- **FR-004**: Minutes today MUST come from the same honest watch time as Hours (only a video actually playing with the tab visible counts), and MUST be counted for today in the learner's own time zone.
- **FR-005**: The bar MUST update while the learner watches, without a page reload, and MUST NOT move while the video is paused or the tab is hidden.
- **FR-006**: The bar's minutes MUST never disagree with Hours or the Done for today screen for the same learner, language and day.
- **FR-007**: When minutes reach the goal, the bar MUST be full and read "<goal> of <goal> min · done for today". Further watching MUST continue to count toward Hours, and the bar MUST stay full with the same words (never "25 of 20").
- **FR-008**: The bar MUST reset to zero at the learner's local midnight with no message about the previous day.
- **FR-009**: The bar MUST use calm presentation only: no red, no warning or error colours, no alarm wording, no streak or loss language, no pop-ups, and no motion beyond a gentle fill that respects the reduced-motion setting.
- **FR-010**: Signed-out visitors MUST NOT see the bar, and no learner data may be shown to or fetched for them.
- **FR-011**: The bar MUST be accessible: the numbers are always given in words (not only by the fill), the bar exposes its progress to assistive technology, colour contrast meets the product's standard, and it is never a control that needs to be operated.
- **FR-012**: The bar MUST show the correct language's numbers when a learner has more than one language (progress is per language).
- **FR-013**: This feature MUST NOT change how Hours are counted, saved or displayed, and MUST NOT add reminders or notifications.
- **FR-014**: A failure to refresh the number MUST never show an error to the learner; the last known value stays and the bar catches up later.

### Key Entities *(include if feature involves data)*

- **Daily goal**: the learner's minutes-per-day setting for one language (already part of their profile); a whole number of minutes.
- **Minutes today**: whole minutes of honest watch time for one learner and language on the current local day; derived from the same watch time that builds Hours, never stored as a separate truth.
- **Goal bar state**: what is shown: minutes today, goal, fill (0 to 100%) and whether it is done for today.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A signed-in learner can tell how many minutes they have watched today and how many remain, from any page with navigation, in under 2 seconds and without opening another page.
- **SC-002**: While a learner watches with the tab visible, the bar reflects new watch time within 30 seconds, without a reload.
- **SC-003**: For 100% of learner, language and day combinations checked, the bar's minutes equal the minutes Hours and Done for today count for the same day.
- **SC-004**: When a learner passes their goal, the bar stays at 100% with "done for today" wording in 100% of cases, and Hours keeps increasing by the same amounts as before the feature.
- **SC-005**: Across a local midnight, 100% of bars start the new day at zero minutes, with no negative or guilt-framed message anywhere.
- **SC-006**: Signed-out visitors see the bar on 0% of pages.
- **SC-007**: The bar passes the product's accessibility checks: readable by a screen reader as "Today, N of G minutes", text contrast at least 4.5:1, and no layout shift when its numbers change.

## Assumptions

- The minutes-per-day setting already exists per language (chosen in onboarding and editable in session settings) and has a default when missing; this feature reads it and does not add a new setting.
- "Today" is computed in the learner's time zone as already stored or detected for Hours and the rhythm calendar; this feature reuses that rule and does not introduce its own.
- The Done for today screen already shows "today's minutes" from honest watch time; the bar uses the identical figure.
- The sidebar Hours card and the phone top bar from the navigation redesign (spec 012) are where the bar sits; the phone strip is part of the phone layout under the top bar, as in `NavPhone.dc.html`.
- Minutes are shown as whole minutes, rounded down; the fill may use the exact fraction.
- The bar is for learners only; creator and owner panels do not show it.
- Out of scope: changing how Hours are counted, reminders or notifications, streaks, weekly goals, and any change to the Done for today screen.
