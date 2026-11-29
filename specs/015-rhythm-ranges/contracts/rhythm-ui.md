# Contract: Rhythm section (UI)

Section `aria-labelledby="rhythm-heading"` ("Your rhythm"). The heading row (title and the "Show" select) is rendered by the client shell; the rest is server-rendered content passed to it.

- **Show**: `<label>Show <select>` with options `1w` "1 week", `1m` "1 month", `3m` "3 months", `6m` "6 months". 44 px tall. Value = the current range.
- **Wrapper**: `data-range="1w|1m|3m|6m"`, set on the server from the saved range and updated by the shell.
- **Days** (two layouts, one visible at a time): each day is `<button type="button">` with
  `data-day="YYYY-MM-DD"`, `data-minutes="N"`, `data-step="0..3"`, `data-from="1w|1m|3m|6m|out"`, `aria-pressed`, `title` and `aria-label` equal to the label below.
  - Label: `"Tuesday 12 November, 14 minutes"`, `"Tuesday 12 November, 1 minute"`, `"Tuesday 12 November, rest day"`; today adds `", today"`.
  - Days after today are not drawn: this week's column ends at today.
  - Blank cells (before the period start, or `out`) are `visibility: hidden` buttons with no label, not focusable; a column with no day in the period is `display: none`.
  - No dots, marks or patterns on days. The four steps differ in lightness only.
  - 1 week: seven tiles (last 7 days, oldest first) showing weekday and minutes, 72 px tall. Grid: weekday labels (Mon, Wed, Fri, Sun; `aria-hidden`) and week columns, newest at the right, in a scroll container inside the card.
- **Detail line** below the days: `aria-live="polite"`. Today is selected on open and when the range changes: `"Today · 14 minutes watched"` or `"Today · Rest day"`. Other days: `"Tuesday 12 November · 14 minutes watched"` ("1 minute watched") or `"… · Rest day"`.
- **Key**: "Less", four swatches in the same four shades, "More".
- **Summary**: `"34 days, 11h 20m in this period"` for the visible range ("1 day" for one); followed by "No streaks. A rest day never costs you anything."

## Keyboard
- Tab enters the days at one stop (roving tabindex on the selected day); Tab again leaves.
- Left and Right: previous and next week (same weekday). Up and Down: previous and next day. Home and End: first and last day of the week. Blank and hidden cells are skipped.
- Enter and Space select the focused day (native button).
