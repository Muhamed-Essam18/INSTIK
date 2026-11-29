"use client";

import Link from "next/link";
import { formatHours, spokenHours } from "@/lib/hours/totals";
import { roadmapPath } from "@/lib/routes";
import { HoursRing, useHoursView, type HoursLanguages } from "./hours-view";

type Props = {
  defaultSlug: string;
  /** Slug and code of every language, to find the code for the language in the URL. */
  languages: HoursLanguages;
  /**
   * The learner's total seconds per language code from the server, or undefined for a signed-out visitor
   * (and while the page is loading), which shows a neutral pill with no number.
   */
  initialTotals?: Readonly<Record<string, number>>;
};

/** The phone top bar's Hours pill: a small ring and the hours (docs/design/NavPhone.dc.html). */
export function HoursPill({ defaultSlug, languages, initialTotals }: Props) {
  const { slug, seconds } = useHoursView(defaultSlug, languages, initialTotals);
  return (
    <Link
      href={roadmapPath(slug)}
      aria-label={seconds !== undefined ? `Hours: ${spokenHours(seconds)}` : "Hours"}
      className="flex min-h-11 items-center gap-1.5 rounded-pill bg-cream py-1 pr-2.5 pl-1 text-caption font-bold text-ink no-underline hover:text-ink"
    >
      <HoursRing size={26} seconds={seconds} />
      <span>{seconds !== undefined ? formatHours(seconds) : "—"}</span>
    </Link>
  );
}
