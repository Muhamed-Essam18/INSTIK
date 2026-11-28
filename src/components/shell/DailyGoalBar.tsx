"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { todayIn } from "@/lib/hours/days";
import { goalForDay, goalProgress } from "@/lib/hours/goal-bar";
import { hoursStore } from "@/lib/hours/store";
import { useHoursView, type HoursLanguages } from "./hours-view";

export type DailyGoalEntries = Readonly<Record<string, { minutesPerDay: number; todaySeconds: number }>>;

type Props = {
  /** The Hours card (desktop sidebar) or the strip under the phone top bar. */
  variant: "card" | "strip";
  defaultSlug: string;
  languages: HoursLanguages;
  /** The server's goals and today's counted seconds per language. */
  initialGoals: DailyGoalEntries;
  /** The learner's local day when the server rendered, and their time zone. */
  today: string;
  timeZone: string;
};

const CHECK_EVERY_MS = 30_000;

/** The learner's local day, re-checked every 30 seconds and whenever the tab becomes visible again, so the bar resets at local midnight. */
function useLocalDay(timeZone: string, serverDay: string): string {
  const [day, setDay] = useState(serverDay);
  useEffect(() => {
    const check = () => setDay(todayIn(timeZone, Date.now()));
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [timeZone]);
  return day;
}

/**
 * "Today · 12 of 20 min" and a bar (docs/design/NavDesktop.dc.html and NavPhone.dc.html). Today's minutes are the honest-hours rows the server
 * counted, kept current by the same heartbeat writes that move the Hours pill (both read `hoursStore`). Calm by design: no red, no warning,
 * nothing about a missed day; a value from an earlier day simply reads as zero.
 */
export function DailyGoalBar({ variant, defaultSlug, languages, initialGoals, today, timeZone }: Props) {
  const { slug } = useHoursView(defaultSlug, languages);
  const code = (languages.find((l) => l.slug === slug) ?? languages.find((l) => l.slug === defaultSlug))?.code;
  const live = useSyncExternalStore(hoursStore.subscribe, hoursStore.getTodaySnapshot, hoursStore.getTodayServerSnapshot);
  const nowDay = useLocalDay(timeZone, today);

  useEffect(() => {
    hoursStore.seedToday(
      Object.fromEntries(Object.entries(initialGoals).map(([language, goal]) => [language, goal.todaySeconds])),
      today,
    );
  }, [initialGoals, today]);

  const goal = code ? initialGoals[code] : undefined;
  if (!code || !goal) return null;

  const entry = live[code] ?? { day: today, seconds: goal.todaySeconds };
  const progress = goalProgress({ seconds: goalForDay(entry, nowDay), minutesPerDay: goal.minutesPerDay });
  const wrapper = variant === "strip" ? "border-b border-hairline bg-paper px-space-4 py-2.5" : "";

  return (
    <div className={wrapper}>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-space-2 text-caption">
          <span className="font-semibold text-ink">Today</span>
          <span className="text-slate">{progress.text}</span>
        </div>
        <div
          role="progressbar"
          aria-label="Today"
          aria-valuemin={0}
          aria-valuemax={progress.goal}
          aria-valuenow={progress.minutes}
          aria-valuetext={progress.speech}
          className="h-2 overflow-hidden rounded-pill bg-coral-tint"
        >
          <div className="h-2 rounded-pill bg-coral motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${Math.round(progress.fraction * 1000) / 10}%` }} />
        </div>
      </div>
    </div>
  );
}
