import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { VideoStatusName } from "@/lib/content/status";
import type { StoredThumbnail, ThumbnailStore, ThumbnailTx, ThumbnailVideo } from "./service";

// The Prisma side of thumbnails (spec 013): the only place that writes the new tables. Every creator query is scoped to the acting creator's own
// host page and leaves out deleted videos, so another creator's video looks exactly like a missing one. Nothing here decides anything; the
// rules are in service.ts.

type Db = Prisma.TransactionClient;

const thumbnailSelect = { slot: true, url: true, contentType: true, bytes: true, width: true, height: true, addedByLabel: true } as const;

const videoSelect = {
  id: true,
  status: true,
  durationSeconds: true,
  thumbnailMoment: true,
  thumbnails: { select: thumbnailSelect },
} satisfies Prisma.VideoSelect;

type VideoRow = Prisma.VideoGetPayload<{ select: typeof videoSelect }>;

const toVideo = (row: VideoRow): ThumbnailVideo => ({
  id: row.id,
  status: row.status as VideoStatusName,
  durationSeconds: row.durationSeconds,
  thumbnailMoment: row.thumbnailMoment,
  thumbnails: row.thumbnails,
});

const makeTx = (p: Db): ThumbnailTx => ({
  async lockVideo(videoId) {
    // The row lock: a second transaction on this video waits here until the first one ends.
    await p.$queryRaw`SELECT "id" FROM "Video" WHERE "id" = ${videoId} FOR UPDATE`;
    const row = await p.video.findFirst({ where: { id: videoId, deletedAt: null }, select: videoSelect });
    return row ? toVideo(row) : null;
  },
  async upsertSlot(videoId, row) {
    const data = {
      url: row.url,
      contentType: row.contentType,
      bytes: row.bytes,
      width: row.width,
      height: row.height,
      addedById: row.addedById,
      addedByLabel: row.addedByLabel,
      createdAt: new Date(),
    };
    await p.videoThumbnail.upsert({
      where: { videoId_slot: { videoId, slot: row.slot } },
      create: { videoId, slot: row.slot, ...data },
      update: data,
    });
  },
  async deleteSlot(videoId, slot) {
    await p.videoThumbnail.deleteMany({ where: { videoId, slot } });
  },
  async promoteWaiting(videoId) {
    await p.videoThumbnail.deleteMany({ where: { videoId, slot: "CREATOR" } });
    await p.videoThumbnail.update({ where: { videoId_slot: { videoId, slot: "WAITING" } }, data: { slot: "CREATOR" } });
  },
  async bumpVersion(videoId) {
    await p.video.update({ where: { id: videoId }, data: { thumbnailVersion: { increment: 1 } } });
  },
  async setMoment(videoId, seconds) {
    await p.video.update({ where: { id: videoId }, data: { thumbnailMoment: seconds } });
  },
  async addEvent(event) {
    await p.thumbnailEvent.create({
      data: {
        videoId: event.videoId,
        kind: event.kind,
        slot: event.slot,
        momentSeconds: event.momentSeconds,
        actorId: event.actorId,
        actorLabel: event.actorLabel,
        note: event.note,
        createdAt: event.at,
      },
    });
  },
});

export const prismaThumbnailStore: ThumbnailStore = {
  async loadForCreator(actorId, videoId) {
    const row = await db().video.findFirst({ where: { id: videoId, deletedAt: null, host: { userId: actorId } }, select: videoSelect });
    return row ? toVideo(row) : null;
  },

  async loadForOwner(videoId) {
    const row = await db().video.findFirst({ where: { id: videoId, deletedAt: null }, select: videoSelect });
    return row ? toVideo(row) : null;
  },

  transaction: (work) => db().$transaction((p) => work(makeTx(p)), { timeout: 20_000, maxWait: 10_000 }),

  async listWaiting() {
    const rows = await db().video.findMany({
      where: { status: "APPROVED", deletedAt: null, thumbnails: { some: { slot: "WAITING" } } },
      select: {
        id: true,
        title: true,
        host: { select: { name: true, user: { select: { name: true } } } },
        thumbnails: { select: { ...thumbnailSelect, createdAt: true } },
      },
    });
    const items = rows.flatMap((row) => {
      const waiting = row.thumbnails.find((t) => t.slot === "WAITING");
      if (!waiting) return [];
      const current: StoredThumbnail | null = row.thumbnails.find((t) => t.slot === "CREATOR") ?? row.thumbnails.find((t) => t.slot === "OWNER") ?? null;
      return [
        {
          since: waiting.createdAt.getTime(),
          item: {
            videoId: row.id,
            title: row.title,
            creatorName: row.host.name.trim() || row.host.user?.name?.trim() || "the creator",
            current,
            waiting,
          },
        },
      ];
    });
    return items.sort((a, b) => a.since - b.since).map((x) => x.item);
  },

  async eventsFor(videoId) {
    const rows = await db().thumbnailEvent.findMany({
      where: { videoId },
      orderBy: { createdAt: "asc" },
      select: { kind: true, slot: true, momentSeconds: true, actorId: true, actorLabel: true, note: true, createdAt: true },
    });
    return rows;
  },
};
