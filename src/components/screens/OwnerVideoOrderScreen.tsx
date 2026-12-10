import { LevelOrderList } from "@/components/owner/LevelOrderList";
import { languageName } from "@/lib/language-name";
import { isAvailable, languages } from "@/lib/languages";
import { LEVELS_ALL, LEVEL_NAMES } from "@/lib/levels/rules";
import { listLevelVideos } from "@/lib/review/order-instance";
import { ownerVideoOrderPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";

/**
 * The owner's Video order page: for each stage the live videos in order. The first three are free, so this is where free access is controlled.
 * A utility screen for the Instik team only (constitution VI). Reads the session and the database, so it renders behind Suspense.
 */
export async function OwnerVideoOrderScreen() {
  const actor = await requireOwner(ownerVideoOrderPath());
  const groups = await Promise.all(
    languages.filter(isAvailable).map(async (language) => ({
      language,
      stages: await Promise.all(LEVELS_ALL.map(async (level) => ({ level, videos: await listLevelVideos(actor, language.code, level) }))),
    })),
  );
  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-col gap-space-2">
        <h1 className="m-0 font-display text-title text-ink">Video order</h1>
        <p className="m-0 text-body-lg text-slate">The first three videos of each stage are free. Move videos up or down to change which ones.</p>
      </div>
      {groups.map(({ language, stages }) => (
        <div key={language.code} className="flex flex-col gap-space-4">
          <h2 className="m-0 font-display text-heading text-ink">{languageName(language)}</h2>
          {stages.map(({ level, videos }) => (
            <LevelOrderList key={`${language.code}-${level}-${videos.map((v) => v.id).join(",")}`} languageCode={language.code} level={level} levelName={LEVEL_NAMES[level]} initial={videos.map((v) => ({ id: v.id, title: v.title }))} />
          ))}
        </div>
      ))}
    </div>
  );
}
