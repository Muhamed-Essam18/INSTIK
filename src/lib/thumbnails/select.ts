import type { ThumbnailSlot } from "@/generated/prisma/client";

const shown: ThumbnailSlot[] = ["CREATOR", "OWNER"];

/** The fragment learner video reads add to their `include`: the two shown slots, never WAITING (spec 013, constitution VIII). */
export const learnerThumbnails = {
  thumbnails: { where: { slot: { in: shown } }, select: { slot: true, url: true } },
} as const;
