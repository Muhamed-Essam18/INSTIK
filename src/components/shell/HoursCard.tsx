"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { formatHours, spokenHours } from "@/lib/hours/totals";
import { roadmapPath } from "@/lib/routes";
import { HoursRing, useHoursView, type HoursLanguages } from "./hours-view";

type Props = {
  defaultSlug: string;
  languages: HoursLanguages;
  initialTotals?: Readonly<Record<string, number>>;
  /** The daily goal bar goes here (a later spec); empty until then. */
  goal?: ReactNode;
};

/** The sidebar's Hours card: the ring, the hours, and a reserved place for the daily goal bar. */
export function HoursCard({ defaultSlug, languages, initialTotals, goal }: Props) {
  const { slug, seconds } = useHoursView(defaultSlug, languages, initialTotals);
  return (
    <div className="flex flex-col gap-space-3 rounded-md bg-cream p-space-3">
      <Link
        href={roadmapPath(slug)}
        aria-label={seconds !== undefined ? `Hours: ${spokenHours(seconds)}` : "Hours"}
        className="flex min-h-11 items-center gap-2.5 text-ink no-underline hover:text-ink"
      >
        <HoursRing size={32} seconds={seconds} />
        <span className="flex flex-col leading-[18px]">
          <span className="text-xs font-medium text-slate">Hours</span>
          <span className="text-body font-bold">{seconds !== undefined ? formatHours(seconds) : "—"}</span>
        </span>
      </Link>
      {goal}
    </div>
  );
}
