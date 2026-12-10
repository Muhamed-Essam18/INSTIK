import "server-only";
import { db } from "@/lib/db";
import { freeSet, type FreeSetVideo } from "./free-set";

/** One indexed read of the live videos of a language: just what the free set needs. */
export async function liveVideosForFreeSet(languageCode: string): Promise<FreeSetVideo[]> {
  const rows = await db().video.findMany({
    where: { languageCode, status: "APPROVED", deletedAt: null, level: { not: null } },
    select: { id: true, languageCode: true, level: true, levelOrder: true },
  });
  return rows.map((r) => ({ ...r, live: true }));
}

/** The ids of the free videos of a language, derived on every read so a reorder, move or takedown shows at once. */
export async function freeIdsFor(languageCode: string): Promise<Set<string>> {
  return freeSet(await liveVideosForFreeSet(languageCode));
}

/** "free" or "full" for one video, from the derived free set. A video that is not live is never free (so it is signed, not public). */
export async function accessForVideo(languageCode: string, videoId: string): Promise<"free" | "full"> {
  return (await freeIdsFor(languageCode)).has(videoId) ? "free" : "full";
}
