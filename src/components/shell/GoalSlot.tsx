import { getDailyGoals } from "@/lib/hours/queries";
import { languages } from "@/lib/languages";
import { getLearner } from "@/lib/session";
import { DailyGoalBar } from "./DailyGoalBar";

const choices = languages.map(({ slug, code }) => ({ slug, code }));

/**
 * The daily goal bar for a signed-in learner, in the Hours card (`card`) or under the phone top bar (`strip`). A signed-out visitor gets
 * nothing, and no hours are read for them. Reads the session and the learner's hours, so it renders behind its own Suspense boundary.
 */
export async function GoalSlot({ defaultSlug, variant }: { defaultSlug: string; variant: "card" | "strip" }) {
  const learner = await getLearner();
  if (!learner) return null;
  const { goals, today, timeZone } = await getDailyGoals(learner.id);
  return <DailyGoalBar variant={variant} defaultSlug={defaultSlug} languages={choices} initialGoals={goals} today={today} timeZone={timeZone} />;
}
