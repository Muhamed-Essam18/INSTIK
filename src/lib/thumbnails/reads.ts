import "server-only";
import { db } from "@/lib/db";
import { accessOf } from "@/lib/access/free-set";
import { freeIdsFor } from "@/lib/access/store";
import { approvedOnly } from "@/lib/content";
import { learnerThumbnails } from "./select";
import { resolveForVideo, type ThumbnailRow } from "./resolve";
import type { ResolvedThumbnail } from "./rules";

// Learner reads of thumbnails (constitution VIII and XI): only Approved videos, only the CREATOR and OWNER pictures. The WAITING slot is
// never selected here, so no learner code can show a picture an owner has not approved.

export type LearnerThumbnailInput = {
  videoId: string;
  thumbnails: ThumbnailRow[];
  thumbnailMoment: number | null;
  thumbnailVersion: number;
  durationSeconds: number | null;
  playbackId: string | null;
  access: "free" | "full";
  resolved: ResolvedThumbnail;
};

/** For each Approved video in a language: what the resolver needs, and what it gives. */
export async function thumbnailInputs(languageCode: string): Promise<LearnerThumbnailInput[]> {
  const free = await freeIdsFor(languageCode);
  const rows = await db().video.findMany({
    where: { languageCode, ...approvedOnly },
    select: {
      id: true,
      playbackId: true,
      durationSeconds: true,
      thumbnailMoment: true,
      thumbnailVersion: true,
      ...learnerThumbnails,
    },
  });
  return rows.map((row) => ({
    videoId: row.id,
    thumbnails: row.thumbnails,
    thumbnailMoment: row.thumbnailMoment,
    thumbnailVersion: row.thumbnailVersion,
    durationSeconds: row.durationSeconds,
    playbackId: row.playbackId,
    access: accessOf(free, row.id),
    resolved: resolveForVideo(row),
  }));
}
