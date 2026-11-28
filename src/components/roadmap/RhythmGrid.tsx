import { RhythmShell } from "@/components/roadmap/RhythmShell";
import {
  formatDayLabel,
  formatSummary,
  formatWeekdayShort,
  RANGES,
  type RangeId,
  type Rhythm,
  type RhythmDay,
} from "@/lib/hours/rhythm";

const WEEKDAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

function DayButton({ d, today, tile }: { d: RhythmDay; today: string; tile: boolean }) {
  const label = formatDayLabel(d.day, d.minutes, today);
  return (
    <button
      type="button"
      className={tile ? "rhythm-tile" : "rhythm-cell"}
      data-day={d.day}
      data-minutes={d.minutes}
      data-step={d.step}
      data-from={d.from}
      aria-pressed={d.today}
      aria-label={label}
      title={label}
    >
      {tile ? `${formatWeekdayShort(d.day)}${d.minutes > 0 ? `\n${d.minutes} min` : ""}` : null}
    </button>
  );
}

/**
 * "Your rhythm": minutes watched per day. Every range is drawn here, on the server, once; the client shell only chooses which one shows
 * (the `data-range` on its wrapper) and handles the selected day. No streaks and nothing to lose.
 */
export function RhythmGrid({ rhythm, range }: { rhythm: Rhythm; range: RangeId }) {
  const today = rhythm.tiles[rhythm.tiles.length - 1].day;
  const todayMinutes = rhythm.tiles[rhythm.tiles.length - 1].minutes;

  const days = (
    <>
      <div className="rhythm-tiles-view grid grid-cols-7 gap-[10px]" role="group" aria-label="Days you watched, last 7 days">
        {rhythm.tiles.map((d) => (
          <DayButton key={d.day} d={d} today={today} tile />
        ))}
      </div>
      <div className="rhythm-grid-view flex min-w-0 gap-space-2">
        <div aria-hidden="true" className="rhythm-weekdays">
          {WEEKDAY_LABELS.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>
        <div className="rhythm-scroll min-w-0 overflow-x-auto" role="group" aria-label="Days you watched">
          <div className="rhythm-cols">
            {rhythm.columns.map((c) => (
              <div key={c.days[0].day} className="rhythm-col" data-from={c.from}>
                {c.days.map((d) =>
                  d.from === "out" ? <span key={d.day} aria-hidden="true" className="rhythm-blank" /> : <DayButton key={d.day} d={d} today={today} tile={false} />,
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );

  const footer = (
    <div className="flex flex-wrap items-center gap-space-4 text-caption text-slate">
      <span className="flex items-center gap-space-2">
        Less
        <span aria-hidden="true" className="rhythm-key-0 size-3.5 rounded-[4px]" />
        <span aria-hidden="true" className="rhythm-key-1 size-3.5 rounded-[4px]" />
        <span aria-hidden="true" className="rhythm-key-2 size-3.5 rounded-[4px]" />
        <span aria-hidden="true" className="rhythm-key-3 size-3.5 rounded-[4px]" />
        More
      </span>
      {RANGES.map((r) => (
        <span key={r.id} className="rhythm-summary" data-for={r.id}>
          {formatSummary(rhythm.summaries[r.id])}
        </span>
      ))}
      <span>No streaks. A rest day never costs you anything.</span>
    </div>
  );

  return <RhythmShell initialRange={range} today={today} todayMinutes={todayMinutes} days={days} footer={footer} />;
}
