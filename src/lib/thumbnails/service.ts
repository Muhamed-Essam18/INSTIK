import type { VideoStatusName } from "@/lib/content/status";
import type { Actor } from "@/lib/roles/actor";
import { canUpload } from "@/lib/creator/can-upload";
import { NOTE_MAX, checkMoment, checkThumbnailImage } from "./rules";

// What creators and owners do with thumbnails (spec 013): add, replace, remove, approve, decline, set the frame moment. The database
// (`ThumbnailStore`) and the file storage (`ThumbnailFiles`) are passed in, so every rule is tested without either.
//
// Order inside every write that stores a file: check who and what, put the new file, write the database (row, version, event) in one
// transaction, and only then delete the old file. A failure at any step leaves the old picture in place.

export type Slot = "CREATOR" | "OWNER" | "WAITING";
export type EventKind = "ADDED" | "REPLACED" | "REMOVED" | "MOMENT_SET" | "APPROVED" | "DECLINED";

export type StoredThumbnail = { slot: Slot; url: string; contentType: string; bytes: number; width: number; height: number; addedByLabel: string };

export type ThumbnailVideo = {
  id: string;
  status: VideoStatusName;
  durationSeconds: number | null;
  thumbnailMoment: number | null;
  thumbnails: StoredThumbnail[];
};

export type NewThumbnail = StoredThumbnail & { addedById: string };

export type NewEvent = {
  videoId: string;
  kind: EventKind;
  slot: Slot | null;
  momentSeconds: number | null;
  actorId: string;
  actorLabel: string;
  note: string | null;
  at: Date;
};

export type ThumbnailEventRecord = {
  kind: EventKind;
  slot: Slot | null;
  momentSeconds: number | null;
  actorId: string | null;
  actorLabel: string;
  note: string | null;
  createdAt: Date;
};

export interface ThumbnailTx {
  /** Locks the video row and returns it with its stored pictures. Null for a missing or soft-deleted video. */
  lockVideo(videoId: string): Promise<ThumbnailVideo | null>;
  /** Writes the picture of a slot, replacing any that is there (at most one per video and slot). */
  upsertSlot(videoId: string, row: NewThumbnail): Promise<void>;
  deleteSlot(videoId: string, slot: Slot): Promise<void>;
  /** The waiting picture becomes the creator's picture; the old creator picture row goes. */
  promoteWaiting(videoId: string): Promise<void>;
  bumpVersion(videoId: string): Promise<void>;
  setMoment(videoId: string, seconds: number | null): Promise<void>;
  addEvent(event: NewEvent): Promise<void>;
}

export type WaitingItem = {
  videoId: string;
  title: string;
  creatorName: string;
  current: StoredThumbnail | null;
  waiting: StoredThumbnail;
};

export interface ThumbnailStore {
  /** The acting creator's own video (not deleted), or null: another creator's video looks like a missing one. */
  loadForCreator(actorId: string, videoId: string): Promise<ThumbnailVideo | null>;
  /** Any video that is not deleted, or null. */
  loadForOwner(videoId: string): Promise<ThumbnailVideo | null>;
  transaction<T>(work: (tx: ThumbnailTx) => Promise<T>): Promise<T>;
  /** Live (Approved) videos that have a waiting picture, oldest first. */
  listWaiting(): Promise<WaitingItem[]>;
  eventsFor(videoId: string): Promise<ThumbnailEventRecord[]>;
}

export interface ThumbnailFiles {
  put(input: { videoId: string; bytes: Uint8Array; ext: string; contentType: string }): Promise<string>;
  remove(url: string): Promise<void>;
}

export type Failure =
  | { ok: false; reason: "not-found" | "not-allowed" | "not-set-up" | "failed" | "not-in-review" | "not-ready" }
  | { ok: false; reason: "invalid"; message: string };

export type Deps = { store: ThumbnailStore; files: ThumbnailFiles | null; now?: () => Date };

const labelOf = (actor: Actor): string => actor.name?.trim() || actor.email.trim() || "Someone";
const isOwner = (actor: Actor | null | undefined): actor is Actor => Boolean(actor && actor.role === "owner");
const REVIEWABLE: readonly VideoStatusName[] = ["IN_REVIEW", "CHANGES_REQUESTED"];
const failed = (value: ThumbnailVideo | Failure): value is Failure => "ok" in value;

export function createThumbnailService(deps: Deps) {
  const now = () => (deps.now ?? (() => new Date()))();

  /** Deleting an old file is best effort: an orphan file is harmless, a missing thumbnail is not. */
  async function forget(urls: readonly (string | undefined)[]) {
    if (!deps.files) return;
    for (const url of urls) {
      if (url) await deps.files.remove(url).catch(() => console.error("[thumbnails] could not delete an old picture"));
    }
  }

  /**
   * Stores bytes as a picture: file first, then one transaction (row, version, event). `slotFor` decides the slot from the locked video, so a
   * status that changed since it was loaded is honoured; a failure from it stops the write before anything is saved.
   */
  async function storePicture(
    actor: Actor,
    videoId: string,
    bytes: Uint8Array,
    slotFor: (video: ThumbnailVideo) => Slot | Failure,
  ): Promise<{ ok: true; slot: Slot } | Failure> {
    if (!deps.files) return { ok: false, reason: "not-set-up" };
    const checked = checkThumbnailImage(bytes);
    if (!checked.ok) return { ok: false, reason: "invalid", message: checked.message };

    let url: string;
    try {
      url = await deps.files.put({ videoId, bytes, ext: checked.ext, contentType: checked.contentType });
    } catch {
      return { ok: false, reason: "failed" };
    }

    let result: { slot: Slot; old: string | undefined } | Failure;
    try {
      result = await deps.store.transaction(async (tx): Promise<{ slot: Slot; old: string | undefined } | Failure> => {
        const video = await tx.lockVideo(videoId);
        if (!video) return { ok: false, reason: "not-found" };
        const slot = slotFor(video);
        if (typeof slot !== "string") return slot;
        const existing = video.thumbnails.find((t) => t.slot === slot);
        await tx.upsertSlot(videoId, {
          slot,
          url,
          contentType: checked.contentType,
          bytes: checked.bytes,
          width: checked.width,
          height: checked.height,
          addedById: actor.id,
          addedByLabel: labelOf(actor),
        });
        // A waiting picture changes nothing learners see, so it does not bump the version.
        if (slot !== "WAITING") await tx.bumpVersion(videoId);
        await tx.addEvent({ videoId, kind: existing ? "REPLACED" : "ADDED", slot, momentSeconds: null, actorId: actor.id, actorLabel: labelOf(actor), note: null, at: now() });
        return { slot, old: existing?.url };
      });
    } catch {
      await forget([url]);
      return { ok: false, reason: "failed" };
    }
    if ("ok" in result) {
      await forget([url]);
      return result;
    }
    await forget([result.old]);
    return { ok: true, slot: result.slot };
  }

  async function removeSlots(actor: Actor, videoId: string, slots: Slot[]): Promise<{ ok: true } | Failure> {
    let urls: string[];
    try {
      const outcome = await deps.store.transaction(async (tx) => {
        const video = await tx.lockVideo(videoId);
        if (!video) return null;
        const present = slots.flatMap((slot) => video.thumbnails.filter((t) => t.slot === slot));
        if (present.length === 0) return [];
        for (const row of present) await tx.deleteSlot(videoId, row.slot);
        // What learners could have seen changes only when a shown picture goes; a waiting one alone changes nothing for them.
        const shown = present.find((t) => t.slot !== "WAITING");
        if (shown) await tx.bumpVersion(videoId);
        await tx.addEvent({ videoId, kind: "REMOVED", slot: shown ? shown.slot : "WAITING", momentSeconds: null, actorId: actor.id, actorLabel: labelOf(actor), note: null, at: now() });
        return present.map((t) => t.url);
      });
      if (outcome === null) return { ok: false, reason: "not-found" };
      urls = outcome;
    } catch {
      return { ok: false, reason: "failed" };
    }
    await forget(urls);
    return { ok: true };
  }

  // ---- The creator -----------------------------------------------------------------------------------------------------

  const ownVideo = async (actor: Actor | null | undefined, videoId: string): Promise<ThumbnailVideo | Failure> => {
    if (!actor || !canUpload(actor)) return { ok: false, reason: "not-allowed" };
    return (await deps.store.loadForCreator(actor.id, videoId)) ?? { ok: false, reason: "not-found" };
  };

  /** On a live video the new picture waits for an owner; otherwise it is the creator's picture at once. */
  async function setCreatorThumbnail(
    actor: Actor | null | undefined,
    videoId: string,
    bytes: Uint8Array,
  ): Promise<{ ok: true; state: "saved" | "waiting" } | Failure> {
    const video = await ownVideo(actor, videoId);
    if (failed(video)) return video;
    const result = await storePicture(actor as Actor, videoId, bytes, (v) => (v.status === "APPROVED" ? "WAITING" : "CREATOR"));
    return result.ok ? { ok: true, state: result.slot === "WAITING" ? "waiting" : "saved" } : result;
  }

  /** Removes the creator's picture and any waiting one at once; a no-op when there is none. */
  async function removeCreatorThumbnail(actor: Actor | null | undefined, videoId: string): Promise<{ ok: true } | Failure> {
    const video = await ownVideo(actor, videoId);
    if (failed(video)) return video;
    return removeSlots(actor as Actor, videoId, ["CREATOR", "WAITING"]);
  }

  /** Removes only the creator's own waiting picture. */
  async function cancelWaitingThumbnail(actor: Actor | null | undefined, videoId: string): Promise<{ ok: true } | Failure> {
    const video = await ownVideo(actor, videoId);
    if (failed(video)) return video;
    return removeSlots(actor as Actor, videoId, ["WAITING"]);
  }

  // ---- The owner -------------------------------------------------------------------------------------------------------

  const ownerVideo = async (actor: Actor | null | undefined, videoId: string): Promise<ThumbnailVideo | Failure> => {
    if (!isOwner(actor)) return { ok: false, reason: "not-allowed" };
    return (await deps.store.loadForOwner(videoId)) ?? { ok: false, reason: "not-found" };
  };

  /** The owner's own picture: only while the video is in review or waiting on its creator (the review page). */
  async function setOwnerThumbnail(actor: Actor | null | undefined, videoId: string, bytes: Uint8Array): Promise<{ ok: true } | Failure> {
    const video = await ownerVideo(actor, videoId);
    if (failed(video)) return video;
    if (!REVIEWABLE.includes(video.status)) return { ok: false, reason: "not-in-review" };
    const result = await storePicture(actor as Actor, videoId, bytes, (v) => (REVIEWABLE.includes(v.status) ? "OWNER" : { ok: false, reason: "not-in-review" }));
    return result.ok ? { ok: true } : result;
  }

  async function removeOwnerThumbnail(actor: Actor | null | undefined, videoId: string): Promise<{ ok: true } | Failure> {
    const video = await ownerVideo(actor, videoId);
    if (failed(video)) return video;
    return removeSlots(actor as Actor, videoId, ["OWNER"]);
  }

  /** Picks the second the automatic frame is taken at; null goes back to the default moment. */
  async function setFrameMoment(actor: Actor | null | undefined, videoId: string, seconds: number | null): Promise<{ ok: true; seconds: number | null } | Failure> {
    const video = await ownerVideo(actor, videoId);
    if (failed(video)) return video;
    if (seconds !== null) {
      if (!video.durationSeconds) return { ok: false, reason: "not-ready" };
      const checked = checkMoment(seconds, video.durationSeconds);
      if (!checked.ok) return { ok: false, reason: "invalid", message: checked.message };
    }
    const by = actor as Actor;
    try {
      const done = await deps.store.transaction(async (tx) => {
        if (!(await tx.lockVideo(videoId))) return false;
        await tx.setMoment(videoId, seconds);
        await tx.bumpVersion(videoId);
        await tx.addEvent({ videoId, kind: "MOMENT_SET", slot: null, momentSeconds: seconds, actorId: by.id, actorLabel: labelOf(by), note: null, at: now() });
        return true;
      });
      return done ? { ok: true, seconds } : { ok: false, reason: "not-found" };
    } catch {
      return { ok: false, reason: "failed" };
    }
  }

  /** The waiting picture replaces the creator's, in one transaction; the old file goes afterwards. */
  async function approveWaitingThumbnail(actor: Actor | null | undefined, videoId: string): Promise<{ ok: true } | Failure> {
    const video = await ownerVideo(actor, videoId);
    if (failed(video)) return video;
    const by = actor as Actor;
    let old: string | undefined;
    try {
      const outcome = await deps.store.transaction(async (tx) => {
        const locked = await tx.lockVideo(videoId);
        if (!locked || !locked.thumbnails.some((t) => t.slot === "WAITING")) return null;
        await tx.promoteWaiting(videoId);
        await tx.bumpVersion(videoId);
        await tx.addEvent({ videoId, kind: "APPROVED", slot: "CREATOR", momentSeconds: null, actorId: by.id, actorLabel: labelOf(by), note: null, at: now() });
        return { old: locked.thumbnails.find((t) => t.slot === "CREATOR")?.url };
      });
      if (!outcome) return { ok: false, reason: "not-found" };
      old = outcome.old;
    } catch {
      return { ok: false, reason: "failed" };
    }
    await forget([old]);
    return { ok: true };
  }

  /** Declines the waiting picture with a note the creator reads; the creator's current picture stays. */
  async function declineWaitingThumbnail(actor: Actor | null | undefined, videoId: string, note: string): Promise<{ ok: true } | Failure> {
    const video = await ownerVideo(actor, videoId);
    if (failed(video)) return video;
    const trimmed = (note ?? "").trim();
    if (!trimmed) return { ok: false, reason: "invalid", message: "Please add a short note so the creator knows why." };
    if (trimmed.length > NOTE_MAX) return { ok: false, reason: "invalid", message: `Please keep the note to ${NOTE_MAX} characters.` };
    const by = actor as Actor;
    let gone: string;
    try {
      const outcome = await deps.store.transaction(async (tx) => {
        const locked = await tx.lockVideo(videoId);
        const waiting = locked?.thumbnails.find((t) => t.slot === "WAITING");
        if (!locked || !waiting) return null;
        await tx.deleteSlot(videoId, "WAITING");
        await tx.addEvent({ videoId, kind: "DECLINED", slot: "WAITING", momentSeconds: null, actorId: by.id, actorLabel: labelOf(by), note: trimmed, at: now() });
        return { url: waiting.url };
      });
      if (!outcome) return { ok: false, reason: "not-found" };
      gone = outcome.url;
    } catch {
      return { ok: false, reason: "failed" };
    }
    await forget([gone]);
    return { ok: true };
  }

  /** Live videos with a waiting picture. Owners only; anyone else gets null. */
  async function listWaiting(actor: Actor | null | undefined): Promise<WaitingItem[] | null> {
    if (!isOwner(actor)) return null;
    return deps.store.listWaiting();
  }

  /** The thumbnail history of a video this actor may see: a creator's own, any for an owner; null when they may not. */
  async function history(actor: Actor | null | undefined, videoId: string): Promise<ThumbnailEventRecord[] | null> {
    if (!actor) return null;
    let visible: ThumbnailVideo | null = null;
    if (actor.role === "owner") visible = await deps.store.loadForOwner(videoId);
    else if (actor.role === "creator" || actor.isCreator) visible = await deps.store.loadForCreator(actor.id, videoId);
    return visible ? deps.store.eventsFor(videoId) : null;
  }

  return {
    setCreatorThumbnail,
    removeCreatorThumbnail,
    cancelWaitingThumbnail,
    setOwnerThumbnail,
    removeOwnerThumbnail,
    setFrameMoment,
    approveWaitingThumbnail,
    declineWaitingThumbnail,
    listWaiting,
    history,
  };
}

export type ThumbnailService = ReturnType<typeof createThumbnailService>;
