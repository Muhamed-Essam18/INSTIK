# Feature Specification: Rhythm Ranges and Per-Day Minutes

**Feature Branch**: `015-rhythm-ranges`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description: "Rhythm ranges and per-day minutes. The rhythm calendar on the Roadmap page gets a "Show" dropdown: 1 week, 1 month, 3 months, 6 months (default 3 months, choice remembered). Each day is shaded by minutes watched in four steps (rest day, under 10, 10 to 19, 20 or more) with a Less to More key; colour is never the only signal. Hover shows date and minutes; click or tap shows "date · N minutes watched" (or "Rest day") below the calendar. A summary line shows days watched and total time in the period. 1 week shows seven large day tiles; longer ranges use the week-column grid, fitting phones without horizontal scrolling where possible. Minutes per day come from honest watch time plus added time, in the learner's time zone, the same as Hours. No streaks. Out of scope: comparing periods, exporting."

Design read first: `docs/design/Progress.dc.html` (the "Your rhythm" section: the "Show" select, weekday labels, day buttons with title and aria-label, the detail line under the grid, the Less to More key and summary, and "No streaks. A rest day never costs you anything.").

## Clarifications

### Session 2026-11-28

- Q: Should the chosen range be remembered only in the browser, or saved to the account? → A: Saved to the account so it follows the learner across devices (the page opens on the saved range, so no separate browser copy is needed).
- Decisions after analysis: no dots or other marks on days; the four steps are four shades that differ in lightness, as in the design, plus the label, the hover title and the selected-day line. 1 week is the last 7 days ending today (as in the design). The calendar opens with today selected. The summary reads "N days, Xh Ym in this period" as in the design. Day squares use the design's sizes (30, 22 and 14 px); on narrow screens the grid scrolls sideways inside its card, opened on today.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See how much I watched each day (Priority: P1)

A signed-in learner opens the Roadmap and sees "Your rhythm". Every day in the calendar is shaded by how many minutes they watched that day, in four steps: a rest day (nothing), under 10 minutes, 10 to 19 minutes, and 20 minutes or more. A "Less … More" key under the calendar shows the four shades. Colour is never the only signal: every day has a text label that says its date and minutes (or "Rest day"), so it can be read without seeing the shade.

**Why this priority**: The shading by minutes is the core upgrade from today's yes/no days. It tells the learner how a day went, not just whether it happened.

**Independent Test**: With a learner who watched 0, 6, 14 and 25 minutes on four different days, open the Roadmap. The four days show four different shades, the key shows the same four shades from Less to More, and each day's label reads its date and minutes ("Rest day" for the zero day).

**Acceptance Scenarios**:

1. **Given** a day with no watch time and no added time, **When** the calendar shows it, **Then** it uses the lightest "rest day" shade and its label says "Rest day".
2. **Given** days with 1 to 9, 10 to 19, and 20 or more minutes, **When** the calendar shows them, **Then** each uses its own distinct shade, getting stronger with more minutes.
3. **Given** a screen reader or someone who cannot tell the shades apart, **When** they move through the days, **Then** each day announces its date and minutes (or "Rest day"), and today is identified as today.
4. **Given** the key under the calendar, **When** it is read, **Then** it shows "Less", the four shades in order, and "More", and means the same four steps as the days.
5. **Given** the current week, **When** the calendar shows it, **Then** it ends at today (days still to come are not drawn, as in the design), so nothing looks missed.

---

### User Story 2 - Choose how far back to look (Priority: P1)

The learner picks how much of their rhythm to see from a "Show" dropdown beside the heading: 1 week, 1 month, 3 months or 6 months. The default for a first visit is 3 months. The choice is saved to their account, so the next visit, on any device they sign in on, opens with the range they last picked.

**Why this priority**: Different learners care about different spans: a week for "how's this week going", months for the longer pattern. It is the headline of the request.

**Independent Test**: Open the Roadmap as a new learner: the dropdown reads "3 months". Pick "1 week", reload: it still reads "1 week" and the calendar shows one week. Pick "6 months", leave the Roadmap, come back: "6 months".

**Acceptance Scenarios**:

1. **Given** a learner who has never chosen a range, **When** they open the Roadmap, **Then** "Show" is set to "3 months".
2. **Given** a learner picks a range, **When** the calendar updates, **Then** it shows exactly that period ending today, with no page reload, and the summary line updates for the same period.
3. **Given** a learner picked a range earlier, **When** they return to the Roadmap, **Then** that range is selected again.
4. **Given** a learner has several languages, **When** they pick a range, **Then** the remembered range is one choice for the rhythm view, while the days and minutes shown are always for the language being viewed.
5. **Given** the dropdown, **When** a keyboard or screen reader user opens it, **Then** it is a labelled "Show" control whose four options are readable and operable by keyboard.

---

### User Story 3 - Read one day's minutes (Priority: P1)

Hovering a day with a mouse shows its date and minutes. Clicking or tapping a day shows "date · N minutes watched" (or "date · Rest day") in a line below the calendar, so touch users, who cannot hover, can read exact minutes too. Today is selected when the calendar opens, the selected day is marked, and choosing another day changes the line.

**Why this priority**: Shades give a feel; the exact minutes make it honest. On phones, tapping is the only way to read them.

**Independent Test**: Open the Roadmap: below the calendar reads "Today · N minutes watched" (or "Today · Rest day"). Hover a 14-minute day: a tip shows its date and "14 minutes". Tap the same day: below the calendar reads "Tuesday 12 November · 14 minutes watched". Tap a rest day: "Sunday 10 November · Rest day".

**Acceptance Scenarios**:

1. **Given** the calendar, **When** a learner hovers or keyboard-focuses a day, **Then** its date and minutes are shown.
2. **Given** a day with minutes, **When** it is clicked or tapped, **Then** the line below reads "<date> · N minutes watched" ("1 minute watched" for one) and that day is shown as selected.
3. **Given** a rest day, **When** it is clicked or tapped, **Then** the line reads "<date> · Rest day".
4. **Given** the line below the calendar, **When** its text changes, **Then** assistive technology is told politely, without moving focus.
5. **Given** the learner changes the range and the selected day is no longer in view, **When** the calendar updates, **Then** the selection returns to today and the line shows today's minutes.
6. **Given** the calendar first shows, or the range changes, **When** the learner looks below it, **Then** today is selected and the line reads "Today · N minutes watched" (or "Today · Rest day").

---

### User Story 4 - A summary for the period (Priority: P2)

Next to the key, a single summary line says how many days the learner watched in the chosen period and the total time, for example "34 days, 11h 20m in this period". It changes with the range. The existing calm note stays: "No streaks. A rest day never costs you anything."

**Why this priority**: It turns the grid into one honest sentence about the period.

**Independent Test**: For a learner with known watch and added time over the last 30 days, choose "1 month": the line gives the count of days with any time and the exact total of those days' minutes, formatted as hours and minutes.

**Acceptance Scenarios**:

1. **Given** a chosen range, **When** the summary shows, **Then** "days watched" counts watched days in that range (60 or more counted seconds, or any added time), and the total is the sum of all minutes in that range.
2. **Given** the range changes, **When** the calendar updates, **Then** the summary updates to the new period at the same time.
3. **Given** a period with no watching, **When** the summary shows, **Then** it reads kindly ("0 days, 0h 0m in this period") with no shaming wording.
4. **Given** the summary total, **When** compared with the sum of the days shown, **Then** they agree exactly.

---

### User Story 5 - Fits my screen, including my phone (Priority: P2)

"1 week" shows the last seven days ending today as seven large day tiles in one row, each showing the weekday and its minutes, comfortable to tap. "1 month", "3 months" and "6 months" show the last 30, 91 and 182 days in the week-column grid (one column per week, days stacked Monday to Sunday, with weekday labels). Day squares keep the design's sizes (30, 22 and 14 px). When the grid is wider than its card, it scrolls sideways inside the card, opened on today (the latest week), and the key, detail line and summary stay put.

**Why this priority**: The feature must work on phones, where most short sessions happen.

**Independent Test**: At 360 px width, 1 week shows seven tiles with no horizontal scrolling; 1 month, 3 months and 6 months scroll sideways inside their card only when wider than it, always opening on today. Every day remains reachable and tappable.

**Acceptance Scenarios**:

1. **Given** "1 week", **When** the calendar shows, **Then** seven large tiles show the last seven days ending today, oldest first, with weekday and minutes visible on each.
2. **Given** "1 month", "3 months" or "6 months", **When** the calendar shows, **Then** it is a grid of week columns, Monday to Sunday, newest week at the right, with weekday labels on the left, and days before the period start in the first column are blank cells.
3. **Given** a phone width of about 360 px and "1 week", **When** the calendar shows, **Then** all seven tiles fit with no horizontal scrolling.
4. **Given** a grid wider than its card (for example "6 months" on a phone), **When** the calendar shows, **Then** it scrolls sideways inside the card only, opened on today, and the page itself does not scroll sideways.
5. **Given** any range, **When** the learner rotates or resizes the screen, **Then** the layout adapts without losing the selected day.

---

### Edge Cases

- **A brand-new learner**: no days have time. Every past day is a rest day, the summary reads "0 days, 0h 0m in this period", and the page stays warm, with no "get started" pressure.
- **Time near midnight**: a day is the learner's own local day, matching Hours; time watched at 23:50 and 00:10 lands on two different days.
- **Today, partway through**: today shows its minutes so far; it is not treated as a missed day.
- **Week columns that overhang the period**: weeks start on Monday as in the current calendar. Days in the first column before the period start are blank cells (kept so the weekdays line up) and not counted; columns with no day in the period are not shown; the last column ends at today, with no cells for days still to come.
- **Under a minute watched**: the existing rule stays: a day with less than 60 counted seconds and no added time is a rest day. Added time is always at least one whole minute, so a watched day always shows at least 1 minute and no "under 1 minute" wording is needed. Whole minutes are shown, rounded down.
- **Long periods with sparse data**: 6 months with few days watched must stay readable; the key and summary carry the meaning.
- **Added time outside Instik**: counts toward that day's minutes and shading, identical to how Hours counts it.
- **Saved range cannot be read or saved** (offline, a failed save, cleared browser data): the last known range, or else the default 3 months, is used silently with no error; the choice still applies for the current visit.
- **Languages**: switching language shows that language's days; the range choice stays.
- **Very large days** (several hours): still the top shade; the exact minutes appear in the label and detail line.
- **Reduced motion**: switching range and selecting a day do not animate when the learner prefers reduced motion.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The rhythm section of the Roadmap MUST offer a labelled "Show" dropdown with exactly four options: 1 week, 1 month, 3 months, 6 months.
- **FR-002**: The default range MUST be 3 months, and the learner's most recent choice MUST be saved to their account and restored on later visits on any device.
- **FR-003**: Changing the range MUST update the calendar, the selected-day line and the summary immediately, without a page reload.
- **FR-004**: Each day MUST be shaded by that day's minutes in four steps: rest day (no time), under 10 minutes, 10 to 19 minutes, and 20 minutes or more.
- **FR-005**: A "Less … More" key MUST show the four shades in order.
- **FR-006**: Colour MUST NOT be the only signal: every day MUST have an accessible text label giving its date and minutes (or "Rest day"), and the four steps MUST differ in lightness (as in the design) so they stay distinguishable without hue; the hover title and the selected-day line repeat the minutes.
- **FR-007**: Hovering or keyboard-focusing a day MUST show its date and minutes.
- **FR-008**: The calendar MUST open with today selected. Clicking or tapping a day MUST show "<date> · N minutes watched" (or "<date> · Rest day"; "Today" in place of the date for today) below the calendar, mark that day as selected, and announce the change politely to assistive technology. Changing the range returns the selection to today.
- **FR-009**: A summary line MUST read "N days, Xh Ym in this period" ("1 day" for one), giving the number of days watched and the total time within the chosen period, and agree with the days shown.
- **FR-010**: "1 week" MUST show seven large day tiles for the last seven days ending today, each showing weekday and minutes (the date is in its label). Showing the minutes on the tile is a small addition to the design, which gets updated first (see T009).
- **FR-011**: "1 month", "3 months" and "6 months" MUST use a week-column grid with weekday labels, newest week last, using the design's day sizes (30, 22 and 14 px). When the grid is wider than its card it MUST scroll sideways inside the card, opened on today, without making the page scroll sideways.
- **FR-012**: Minutes per day MUST be the honest watch time (video playing and tab visible) plus time added outside Instik, grouped by the learner's own local day, using the same rules and figures as Hours.
- **FR-013**: Minutes and days MUST be for the language being viewed; the rhythm is never pooled across languages.
- **FR-014**: The calendar MUST NOT show or compute streaks, consecutive-day counts, days missed or any loss language; rest days MUST be neutral, and days still to come MUST NOT be drawn. The note "No streaks. A rest day never costs you anything." MUST remain.
- **FR-015**: Every interactive element (dropdown, day tiles and squares) MUST be reachable and operable by keyboard, have a visible focus state, and be reliable to tap on a phone.
- **FR-016**: This feature MUST NOT change how Hours are counted, saved or displayed, and MUST NOT add comparison between periods, exports, reminders or notifications.
- **FR-017**: Learner copy MUST follow the brand voice (short, warm, honest, never shaming) and use the existing terms ("Hours", "Roadmap"); no internal level names.

### Key Entities *(include if feature involves data)*

- **Day minutes**: for one learner, one language and one local calendar day, the whole minutes made of honest watch time plus added time, and whether the day had any time at all.
- **Rhythm range**: one of 1 week, 1 month, 3 months, 6 months; a preference of the learner, default 3 months.
- **Intensity step**: rest day, under 10, 10 to 19, 20 or more; derived from a day's minutes.
- **Period summary**: days watched and total time for the chosen range, derived from the days shown.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A learner can change the range and see the new calendar and summary in under 1 second, with no page reload.
- **SC-002**: The chosen range is restored on the next visit, including on another device, in 100% of cases where it was saved, and the default (3 months) is used in 100% of other cases without any error shown.
- **SC-003**: For 100% of days checked, the minutes shown equal the minutes Hours counts for the same learner, language and local day, including added time.
- **SC-004**: In 100% of cases the four steps follow the thresholds (none, under 10, 10 to 19, 20 or more), and each step differs in lightness and is also given by the day's text label.
- **SC-005**: A learner can read the exact minutes of any day by hover, keyboard or a single tap in under 3 seconds.
- **SC-006**: At a 360 px wide screen, "1 week" shows all seven tiles with no horizontal scrolling; the longer ranges scroll sideways only inside their card, always opened on today, and the page never scrolls sideways.
- **SC-007**: The period summary's day count and total match the visible days exactly for every range.
- **SC-008**: No streak, missed-day or loss wording appears in the rhythm section, and it meets the product's accessibility checks (text contrast of at least 4.5:1, a screen-reader label on every day, keyboard operable).

## Assumptions

- This replaces the current rhythm view (8 weeks, watched or rest days) on the Roadmap; the 3 month default is longer than today's 8 weeks.
- Added time outside Instik is already recorded against a date for Hours; its minutes count toward that day.
- "1 month", "3 months" and "6 months" mean the most recent 30, 91 and 182 days ending today, shown in Monday-to-Sunday week columns; "1 week" is the most recent 7 days ending today. The summary counts exactly the days in the period (today included).
- Whole minutes are shown, rounded down. The 60-second watched-day rule stays as it is today.
- The remembered range is one preference per learner (not per language), saved to the account; the page already opens on the saved range, so no separate browser copy is needed.
- A day counts as "watched" when it has at least 60 counted seconds or any added time, consistent with the existing meaning of days watched.
- Shade colours and day sizes come from the approved design (docs/design/Progress.dc.html); the four shades differ in lightness, and the label, hover title and selected-day line satisfy "never colour alone". No marks are added to days.
- The Done for today week strip and the daily goal bar are separate and unchanged.
- Out of scope: comparing periods, exporting, streaks, goals shown on the calendar, and any change to how Hours are counted.
