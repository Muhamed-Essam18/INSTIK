import Link from "next/link";
import { Suspense } from "react";
import { languages } from "@/lib/languages";
import { getHoursByLanguage } from "@/lib/hours/queries";
import { roadmapPath } from "@/lib/routes";
import { getLearner } from "@/lib/session";
import { GoalSlot } from "./GoalSlot";
import { HoursCard } from "./HoursCard";
import { HoursPill } from "./HoursPill";
import { HoursRing } from "./hours-view";

const choices = languages.map(({ slug, code }) => ({ slug, code }));

/** Reads the session and the learner's hours, so it renders behind its own Suspense boundary. */
export async function HoursPillSlot({ defaultSlug }: { defaultSlug: string }) {
  const learner = await getLearner();
  if (!learner) return null;
  return <HoursPill defaultSlug={defaultSlug} languages={choices} initialTotals={await getHoursByLanguage(learner.id)} />;
}

/** The sidebar's Hours card for a signed-in learner; nothing for a signed-out visitor. */
export async function HoursCardSlot({ defaultSlug }: { defaultSlug: string }) {
  const learner = await getLearner();
  if (!learner) return null;
  return (
    <HoursCard
      defaultSlug={defaultSlug}
      languages={choices}
      initialTotals={await getHoursByLanguage(learner.id)}
      goal={
        <Suspense fallback={null}>
          <GoalSlot defaultSlug={defaultSlug} variant="card" />
        </Suspense>
      }
    />
  );
}

/**
 * A neutral pill with no number, shown while the top bar loads. It reads no pathname (that would block prerendering
 * of pages with a dynamic segment), so it always links to the default language's Roadmap.
 */
export function HoursPillFallback({ defaultSlug }: { defaultSlug: string }) {
  return (
    <Link
      href={roadmapPath(defaultSlug)}
      aria-label="Hours"
      className="flex min-h-11 items-center gap-1.5 rounded-pill bg-cream py-1 pr-2.5 pl-1 text-caption font-bold text-ink no-underline hover:text-ink"
    >
      <HoursRing size={26} seconds={undefined} />
      <span>—</span>
    </Link>
  );
}
