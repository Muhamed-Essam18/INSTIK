import { createThumbnailService, type EventKind, type Slot, type StoredThumbnail, type ThumbnailEventRecord, type ThumbnailFiles, type ThumbnailStore, type ThumbnailTx, type WaitingItem } from "@/lib/thumbnails/service";
import type { VideoStatusName } from "@/lib/content/status";
import type { Actor } from "@/lib/roles/actor";
import { jpeg } from "./images";

// An in-memory thumbnail store and file store, with failures that can be switched on, for the service tests.

type Video = {
  id: string;
  hostUserId: string;
  title: string;
  status: VideoStatusName;
  durationSeconds: number | null;
  thumbnailMoment: number | null;
  thumbnailVersion: number;
  deletedAt: Date | null;
  thumbnails: (StoredThumbnail & { addedById: string })[];
};

export function setupThumbnails() {
  const videos = new Map<string, Video>();
  const events: (ThumbnailEventRecord & { videoId: string })[] = [];
  const files = new Map<string, true>();
  const flags = { putFails: false, removeFails: false, transactionFails: false as false | "after-write" };
  const log: string[] = [];
  let counter = 0;
  const clock = { now: new Date("2026-11-20T10:00:00Z") };

  const fileApi: ThumbnailFiles = {
    async put({ videoId, ext }) {
      log.push("put");
      if (flags.putFails) throw new Error("storage down");
      const url = `https://abc.public.blob.vercel-storage.com/video-thumbnails/${videoId}/${++counter}.${ext}`;
      files.set(url, true);
      return url;
    },
    async remove(url) {
      log.push("remove");
      if (flags.removeFails) throw new Error("storage down");
      files.delete(url);
    },
  };

  const view = (v: Video) => ({ id: v.id, status: v.status, durationSeconds: v.durationSeconds, thumbnailMoment: v.thumbnailMoment, thumbnails: v.thumbnails.map((t) => ({ slot: t.slot, url: t.url, contentType: t.contentType, bytes: t.bytes, width: t.width, height: t.height, addedByLabel: t.addedByLabel })) });
  const clone = (v: Video): Video => ({ ...v, thumbnails: v.thumbnails.map((t) => ({ ...t })) });

  const store: ThumbnailStore = {
    async loadForCreator(actorId, videoId) {
      const v = videos.get(videoId);
      return v && !v.deletedAt && v.hostUserId === actorId ? view(v) : null;
    },
    async loadForOwner(videoId) {
      const v = videos.get(videoId);
      return v && !v.deletedAt ? view(v) : null;
    },
    async transaction<T>(work: (tx: ThumbnailTx) => Promise<T>): Promise<T> {
      const snapshot = new Map([...videos].map(([k, v]) => [k, clone(v)]));
      const eventCount = events.length;
      const tx: ThumbnailTx = {
        async lockVideo(videoId) {
          const v = videos.get(videoId);
          return v && !v.deletedAt ? view(v) : null;
        },
        async upsertSlot(videoId, row) {
          const v = videos.get(videoId)!;
          v.thumbnails = v.thumbnails.filter((t) => t.slot !== row.slot);
          v.thumbnails.push({ ...row });
        },
        async deleteSlot(videoId, slot) {
          const v = videos.get(videoId)!;
          v.thumbnails = v.thumbnails.filter((t) => t.slot !== slot);
        },
        async promoteWaiting(videoId) {
          const v = videos.get(videoId)!;
          v.thumbnails = v.thumbnails.filter((t) => t.slot !== "CREATOR").map((t) => (t.slot === "WAITING" ? { ...t, slot: "CREATOR" as Slot } : t));
        },
        async bumpVersion(videoId) {
          videos.get(videoId)!.thumbnailVersion += 1;
        },
        async setMoment(videoId, seconds) {
          videos.get(videoId)!.thumbnailMoment = seconds;
        },
        async addEvent(e) {
          events.push({ videoId: e.videoId, kind: e.kind, slot: e.slot, momentSeconds: e.momentSeconds, actorId: e.actorId, actorLabel: e.actorLabel, note: e.note, createdAt: e.at });
        },
      };
      try {
        const result = await work(tx);
        if (flags.transactionFails === "after-write") throw new Error("database down");
        return result;
      } catch (error) {
        videos.clear();
        for (const [k, v] of snapshot) videos.set(k, v);
        events.length = eventCount;
        throw error;
      }
    },
    async listWaiting(): Promise<WaitingItem[]> {
      return [...videos.values()]
        .filter((v) => v.status === "APPROVED" && !v.deletedAt && v.thumbnails.some((t) => t.slot === "WAITING"))
        .map((v) => ({
          videoId: v.id,
          title: v.title,
          creatorName: v.hostUserId,
          current: v.thumbnails.find((t) => t.slot === "CREATOR") ?? v.thumbnails.find((t) => t.slot === "OWNER") ?? null,
          waiting: v.thumbnails.find((t) => t.slot === "WAITING")!,
        }));
    },
    async eventsFor(videoId) {
      return events.filter((e) => e.videoId === videoId).map((e) => ({ kind: e.kind, slot: e.slot, momentSeconds: e.momentSeconds, actorId: e.actorId, actorLabel: e.actorLabel, note: e.note, createdAt: e.createdAt }));
    },
  };

  const build = (withFiles = true) => createThumbnailService({ store, files: withFiles ? fileApi : null, now: () => clock.now });

  return {
    service: build(),
    serviceWithoutFiles: build(false),
    videos,
    events,
    files,
    flags,
    log,
    clock,
    addVideo(id: string, hostUserId: string, status: VideoStatusName = "IN_REVIEW", extra: Partial<Video> = {}): Video {
      const v: Video = { id, hostUserId, title: id, status, durationSeconds: 120, thumbnailMoment: null, thumbnailVersion: 0, deletedAt: null, thumbnails: [], ...extra };
      videos.set(id, v);
      return v;
    },
    /** Puts a picture straight into a slot (with its file) the way an earlier save would have. */
    seed(videoId: string, slot: Slot, name = slot.toLowerCase()) {
      const url = `https://abc.public.blob.vercel-storage.com/video-thumbnails/${videoId}/seed-${name}.jpg`;
      files.set(url, true);
      videos.get(videoId)!.thumbnails.push({ slot, url, contentType: "image/jpeg", bytes: 1000, width: 1920, height: 1080, addedByLabel: "Seed", addedById: "seed" });
      return url;
    },
    urlOf: (videoId: string, slot: Slot) => videos.get(videoId)!.thumbnails.find((t) => t.slot === slot)?.url,
    kinds: (videoId: string): EventKind[] => events.filter((e) => e.videoId === videoId).map((e) => e.kind),
  };
}

export const picture = (width = 1920, height = 1080) => jpeg(width, height);

export const actor = (id: string, role: Actor["role"], extra: Partial<Actor> = {}): Actor => ({ id, email: `${id}@x.com`, name: id, role, ...extra });
