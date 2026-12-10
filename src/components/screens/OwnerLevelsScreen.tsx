import { LevelsForm } from "@/components/owner/LevelsForm";
import { languageName } from "@/lib/language-name";
import { isAvailable, languages } from "@/lib/languages";
import { getLevels, lastLevelsChange } from "@/lib/levels/instance";
import { ownerLevelsPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";

/**
 * The owner's Stages page: the hour thresholds of each available language. A utility screen for the Instik team only, built from the owner
 * components and tokens (constitution VI). Reads the session and the database, so the page renders it behind Suspense.
 */
export async function OwnerLevelsScreen() {
  const actor = await requireOwner(ownerLevelsPath());
  const available = languages.filter(isAvailable);
  const rows = await Promise.all(
    available.map(async (language) => {
      const [thresholds, change] = await Promise.all([getLevels(language.code), lastLevelsChange(actor, language.code)]);
      const when = change ? `Last changed ${change.at.toISOString().slice(0, 10)}${change.byName ? ` by ${change.byName}` : ""}` : null;
      return { language, thresholds: thresholds ? [...thresholds] : [0, 40, 120, 240, 480, 800, 1200], when };
    }),
  );
  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-col gap-space-2">
        <h1 className="m-0 font-display text-title text-ink">Stages</h1>
        <p className="m-0 text-body-lg text-slate">The hours at which each of the seven stages starts, per language. Learners see them as estimates.</p>
      </div>
      {rows.map(({ language, thresholds, when }) => (
        <LevelsForm key={language.code} languageCode={language.code} languageName={languageName(language)} initial={thresholds} lastChange={when} />
      ))}
    </div>
  );
}
