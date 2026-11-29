"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { hoursStore } from "@/lib/hours/store";
import { languageSlugFromPathname } from "@/lib/routes";

export type HoursLanguages = ReadonlyArray<{ slug: string; code: string }>;

/**
 * The language in the URL (else the default) and its total seconds, or undefined while unknown (signed out or loading).
 * The server's totals seed the store; a newer heartbeat total already in the store is never lowered.
 */
export function useHoursView(
  defaultSlug: string,
  languages: HoursLanguages,
  initialTotals?: Readonly<Record<string, number>>,
) {
  const pathname = usePathname();
  const slug = languageSlugFromPathname(pathname) ?? defaultSlug;
  const code = (languages.find((l) => l.slug === slug) ?? languages.find((l) => l.slug === defaultSlug))?.code;
  const live = useSyncExternalStore(hoursStore.subscribe, hoursStore.getSnapshot, hoursStore.getServerSnapshot);

  useEffect(() => {
    if (initialTotals) hoursStore.seed(initialTotals);
  }, [initialTotals]);

  const seconds = initialTotals && code ? (live[code] ?? initialTotals[code] ?? 0) : undefined;
  return { slug, seconds };
}

const RADIUS = 11;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The progress ring: the share of the current hour, nothing drawn while the total is unknown. */
export function HoursRing({ size, seconds }: { size: number; seconds: number | undefined }) {
  const fraction = seconds === undefined ? 0 : (seconds % 3600) / 3600;
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
      <circle cx="14" cy="14" r={RADIUS} fill="none" strokeWidth="4" className="stroke-coral-tint" />
      {fraction > 0 ? (
        <circle
          cx="14"
          cy="14"
          r={RADIUS}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${fraction * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          transform="rotate(-90 14 14)"
          className="stroke-coral"
        />
      ) : null}
    </svg>
  );
}
