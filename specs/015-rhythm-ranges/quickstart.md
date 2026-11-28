# Quickstart: validating Rhythm Ranges

## Prerequisites
- `npm install`, a local database with the migration applied (`npx prisma migrate dev`), and a learner with a profile in one language.
- Seed days: 0, 6, 14 and 25 minutes on four different days, one added-time entry, and one session crossing local midnight.

## Automated
- `npx vitest run tests/unit/hours` covers: thresholds, steps, summary, ranges, bucketing across midnight and time zones, per-language reads, the action, and the shell's keyboard behaviour.
- `npm run lint`, `npx tsc --noEmit`, `npm run build`.

## Manual
1. Open the Roadmap: "Show" reads "3 months"; four shades appear for the seeded days; the key matches; today is selected and the line reads "Today · N minutes watched"; the summary equals the visible days.
2. Pick "1 week": seven large tiles for the last seven days. Reload: still "1 week". Sign in on another browser: still "1 week".
3. Hover a day: date and minutes. Click and tap a day: "Tuesday 12 November · 14 minutes watched"; a rest day: "· Rest day".
4. Keyboard: Tab to the days (one stop), arrows move between days, Enter selects, Tab leaves.
5. At 360 px: 1 week fits with no sideways scroll; 1 month, 3 months and 6 months scroll sideways inside the card only, opened on today; the page itself never scrolls sideways.
6. Compare a day's minutes with Hours (watch total plus added time) for the same day and zone.
7. Switch language: that language's days appear and the range stays.
8. Turn off colour (grayscale emulation): the four shades still differ in lightness, and each day's label and the detail line give the minutes.

See [contracts/rhythm-ui.md](contracts/rhythm-ui.md), [contracts/rhythm-range-action.md](contracts/rhythm-range-action.md) and [data-model.md](data-model.md).
