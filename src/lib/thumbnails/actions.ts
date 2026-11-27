"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { creatorVideoPath, creatorVideosPath, ownerPath, ownerReviewVideoPath, ownerThumbnailsPath } from "@/lib/routes";
import { requireCreator, requireOwner } from "@/lib/session";
import { thumbnailService } from "./instance";
import { THUMBNAIL_INPUT_PROBLEM, thumbnailFailureMessage, type ThumbnailFailure } from "./messages";
import { MAX_BYTES } from "./rules";
import type { Failure } from "./service";

// The thumbnail server actions (spec 013, contracts/server-actions.md). Each one checks the role again on the server, validates its input
// with zod, and hands over to the thumbnail service. None of them returns a Mux id, a token or anyone else's data. A failure is always one of
// the kind messages, never a raw error.

const id = z.string().min(1).max(64);

const TOO_BIG: Failure = { ok: false, reason: "invalid", message: "That picture is over 2 MB. Please choose a smaller one." };

/** The picture bytes from the form, or a failure. A file far over the limit is refused before it is read into memory. */
async function readImage(formData: FormData): Promise<{ videoId: string; bytes: Uint8Array } | ThumbnailFailure> {
  const parsed = id.safeParse(formData.get("videoId"));
  const file = formData.get("image");
  if (!parsed.success || !(file instanceof File)) return THUMBNAIL_INPUT_PROBLEM;
  if (file.size > MAX_BYTES) return thumbnailFailureMessage(TOO_BIG);
  return { videoId: parsed.data, bytes: new Uint8Array(await file.arrayBuffer()) };
}

const refresh = (videoId: string) => {
  revalidatePath(creatorVideoPath(videoId));
  revalidatePath(creatorVideosPath());
  revalidatePath(ownerReviewVideoPath(videoId));
  revalidatePath(ownerThumbnailsPath());
};

// ---- The creator (own videos only) -----------------------------------------------------------------------------------------

/** Adds or replaces the creator's picture. On a live video it waits for an owner ("waiting"); otherwise it is saved at once ("saved"). */
export async function setCreatorThumbnail(formData: FormData): Promise<{ ok: true; state: "saved" | "waiting" } | ThumbnailFailure> {
  const input = await readImage(formData);
  if ("ok" in input) return input;
  const actor = await requireCreator(creatorVideoPath(input.videoId));
  const result = await thumbnailService().setCreatorThumbnail(actor, input.videoId, input.bytes);
  if (!result.ok) return thumbnailFailureMessage(result);
  refresh(input.videoId);
  return result;
}

/** Removes the creator's picture and any waiting one at once. */
export async function removeCreatorThumbnail(input: unknown): Promise<{ ok: true } | ThumbnailFailure> {
  const parsed = z.object({ videoId: id }).safeParse(input);
  if (!parsed.success) return THUMBNAIL_INPUT_PROBLEM;
  const actor = await requireCreator(creatorVideoPath(parsed.data.videoId));
  const result = await thumbnailService().removeCreatorThumbnail(actor, parsed.data.videoId);
  if (!result.ok) return thumbnailFailureMessage(result);
  refresh(parsed.data.videoId);
  return { ok: true };
}

/** Takes back the creator's own waiting picture. */
export async function cancelWaitingThumbnail(input: unknown): Promise<{ ok: true } | ThumbnailFailure> {
  const parsed = z.object({ videoId: id }).safeParse(input);
  if (!parsed.success) return THUMBNAIL_INPUT_PROBLEM;
  const actor = await requireCreator(creatorVideoPath(parsed.data.videoId));
  const result = await thumbnailService().cancelWaitingThumbnail(actor, parsed.data.videoId);
  if (!result.ok) return thumbnailFailureMessage(result);
  refresh(parsed.data.videoId);
  return { ok: true };
}

// ---- The owner -------------------------------------------------------------------------------------------------------------

export async function setOwnerThumbnail(formData: FormData): Promise<{ ok: true } | ThumbnailFailure> {
  const input = await readImage(formData);
  if ("ok" in input) return input;
  const actor = await requireOwner(ownerPath());
  const result = await thumbnailService().setOwnerThumbnail(actor, input.videoId, input.bytes);
  if (!result.ok) return thumbnailFailureMessage(result);
  refresh(input.videoId);
  return { ok: true };
}

export async function removeOwnerThumbnail(input: unknown): Promise<{ ok: true } | ThumbnailFailure> {
  const parsed = z.object({ videoId: id }).safeParse(input);
  if (!parsed.success) return THUMBNAIL_INPUT_PROBLEM;
  const actor = await requireOwner(ownerPath());
  const result = await thumbnailService().removeOwnerThumbnail(actor, parsed.data.videoId);
  if (!result.ok) return thumbnailFailureMessage(result);
  refresh(parsed.data.videoId);
  return { ok: true };
}

/** Picks the second the automatic frame is taken at (whole seconds), or null for the default moment. */
export async function setFrameMoment(input: unknown): Promise<{ ok: true; seconds: number | null } | ThumbnailFailure> {
  const parsed = z.object({ videoId: id, seconds: z.number().nullable() }).safeParse(input);
  if (!parsed.success) return THUMBNAIL_INPUT_PROBLEM;
  const actor = await requireOwner(ownerPath());
  const result = await thumbnailService().setFrameMoment(actor, parsed.data.videoId, parsed.data.seconds);
  if (!result.ok) return thumbnailFailureMessage(result);
  refresh(parsed.data.videoId);
  return result;
}

export async function approveWaitingThumbnail(input: unknown): Promise<{ ok: true } | ThumbnailFailure> {
  const parsed = z.object({ videoId: id }).safeParse(input);
  if (!parsed.success) return THUMBNAIL_INPUT_PROBLEM;
  const actor = await requireOwner(ownerPath());
  const result = await thumbnailService().approveWaitingThumbnail(actor, parsed.data.videoId);
  if (!result.ok) return thumbnailFailureMessage(result);
  refresh(parsed.data.videoId);
  return { ok: true };
}

/** Declines a waiting picture. The note (1 to 500 characters) is what the creator reads. */
export async function declineWaitingThumbnail(input: unknown): Promise<{ ok: true } | ThumbnailFailure> {
  const parsed = z.object({ videoId: id, note: z.string().max(2000) }).safeParse(input);
  if (!parsed.success) return THUMBNAIL_INPUT_PROBLEM;
  const actor = await requireOwner(ownerPath());
  const result = await thumbnailService().declineWaitingThumbnail(actor, parsed.data.videoId, parsed.data.note);
  if (!result.ok) return thumbnailFailureMessage(result);
  refresh(parsed.data.videoId);
  return { ok: true };
}
