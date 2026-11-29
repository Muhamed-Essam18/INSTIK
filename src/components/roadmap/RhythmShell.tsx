"use client";

import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { saveRhythmRange } from "@/lib/hours/settings-actions";
import { detailText, FOCUS_KEYS, moveFocus, RANGES, type FocusKey, type RangeId } from "@/lib/hours/rhythm";

type Props = {
  initialRange: RangeId;
  today: string;
  todayMinutes: number;
  /** The server-rendered days (1 week tiles and the week-column grid). */
  days: ReactNode;
  /** The server-rendered key, summaries and the "No streaks" note. */
  footer: ReactNode;
};

const ORDER: Record<string, number> = { "1w": 0, "1m": 1, "3m": 2, "6m": 3 };

/** "Today · 14 minutes watched" with the day in bold, as in the design. */
function Detail({ text }: { text: string }) {
  const at = text.indexOf(" · ");
  return (
    <>
      <strong>{text.slice(0, at)}</strong>
      {text.slice(at)}
    </>
  );
}

/**
 * The small client part of "Your rhythm": the "Show" dropdown, the selected day and the line under the calendar, roving tabindex and arrow keys.
 * The days themselves are server-rendered buttons passed in as children; this component only reads their data attributes.
 */
export function RhythmShell({ initialRange, today, todayMinutes, days, footer }: Props) {
  const selectId = useId();
  const root = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<RangeId>(initialRange);
  const [selected, setSelected] = useState({ day: today, minutes: todayMinutes });
  const [stop, setStop] = useState(today);
  const [, startTransition] = useTransition();
  const tiles = range === "1w";

  /** The buttons of the layout on show that are drawn for this range, oldest first. */
  function visible(): HTMLButtonElement[] {
    const nodes = root.current?.querySelectorAll<HTMLButtonElement>(tiles ? ".rhythm-tile" : ".rhythm-cell") ?? [];
    return [...nodes].filter((b) => (ORDER[b.dataset.from ?? "out"] ?? 9) <= ORDER[range]).sort((a, b) => (a.dataset.day! < b.dataset.day! ? -1 : 1));
  }

  // Selected day (aria-pressed) and the one tab stop (roving tabindex) over the days drawn now; the rest stay out of the tab order.
  useEffect(() => {
    const drawn = new Set(visible());
    root.current?.querySelectorAll<HTMLButtonElement>("[data-day]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.day === selected.day));
      b.tabIndex = drawn.has(b) && b.dataset.day === stop ? 0 : -1;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, selected, stop]);

  // Open on today: the latest week at the right of the grid.
  useEffect(() => {
    const scroller = root.current?.querySelector<HTMLElement>(".rhythm-scroll");
    if (scroller) scroller.scrollLeft = scroller.scrollWidth;
  }, [range]);

  function choose(next: RangeId) {
    setRange(next);
    setSelected({ day: today, minutes: todayMinutes });
    setStop(today);
    startTransition(async () => {
      try {
        await saveRhythmRange({ range: next });
      } catch {
        // The choice still applies for this visit; it is saved next time.
      }
    });
  }

  function select(button: HTMLButtonElement) {
    setSelected({ day: button.dataset.day!, minutes: Number(button.dataset.minutes) });
    setStop(button.dataset.day!);
  }

  function onClick(e: MouseEvent<HTMLDivElement>) {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-day]");
    if (button) select(button);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-day]");
    if (!button || !FOCUS_KEYS.includes(e.key)) return;
    e.preventDefault();
    const drawn = visible();
    const next = moveFocus(
      drawn.map((b) => b.dataset.day!),
      button.dataset.day!,
      e.key as FocusKey,
      tiles ? "tiles" : "grid",
    );
    const target = drawn.find((b) => b.dataset.day === next);
    if (!target) return;
    setStop(next);
    target.tabIndex = 0;
    target.focus();
  }

  return (
    <section aria-labelledby="rhythm-heading" className="flex min-w-0 flex-[1_1_520px] flex-col gap-space-4 rounded-lg bg-paper p-space-6 sm:p-space-8">
      <div className="flex flex-wrap items-center gap-space-3">
        <h2 id="rhythm-heading" className="m-0 grow font-display text-[26px] leading-8 font-extrabold text-ink">
          Your rhythm
        </h2>
        <label htmlFor={selectId} className="flex items-center gap-space-2 text-label text-ink">
          Show
          <select
            id={selectId}
            value={range}
            onChange={(e) => choose(e.target.value as RangeId)}
            className="h-11 cursor-pointer rounded-md border border-slate bg-paper px-space-3 text-body font-medium text-ink"
          >
            {RANGES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {/* The wrapper handles clicks and keys for the day buttons inside it (events bubble from the buttons). */}
      <div ref={root} className="rhythm flex min-w-0 flex-col gap-space-4" data-range={range} onClick={onClick} onKeyDown={onKeyDown}>
        {days}
        <p aria-live="polite" className="m-0 rounded-md bg-cream px-space-4 py-space-3 text-body text-ink">
          <Detail text={detailText(selected.day, selected.minutes, today)} />
        </p>
        {footer}
      </div>
    </section>
  );
}
