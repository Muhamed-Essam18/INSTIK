import type { Failure } from "./service";

// What a creator or an owner is told when a thumbnail change does not go through: short, warm, never shaming, never a raw error.

export type ThumbnailFailure = { ok: false; message: string };

export function thumbnailFailureMessage(failure: Failure): ThumbnailFailure {
  switch (failure.reason) {
    case "not-allowed":
      return { ok: false, message: "This isn't available to your account." };
    case "not-found":
      return { ok: false, message: "We couldn't find that video." };
    case "not-set-up":
      return { ok: false, message: "Picture upload isn't set up yet. Please try again soon." };
    case "not-in-review":
      return { ok: false, message: "That video isn't in review right now." };
    case "not-ready":
      return { ok: false, message: "That video isn't ready yet, so it has no frames to pick from." };
    case "failed":
      return { ok: false, message: "We couldn't save that picture. Your current one is still in place. Please try again." };
    case "invalid":
      return { ok: false, message: failure.message };
  }
}

export const THUMBNAIL_INPUT_PROBLEM: ThumbnailFailure = { ok: false, message: "Something in that wasn't quite right. Please check and try again." };
