// Turns database rows into the shapes the learner site already uses. Pure: no database access here.

import { resolveForVideo, type ThumbnailRow } from "@/lib/thumbnails/resolve";
import type { ResolvedThumbnail } from "@/lib/thumbnails/rules";
import type { GlossaryEntry, Video } from "./schema";
import type { TopicSlug } from "./taxonomy";
import type { TranscriptLine } from "./transcript";

/**
 * A host as visitors see it. Imported hosts always have every field; a new creator may have no Arabic name,
 * no topics and no story yet, so those are allowed to be empty here (the file-based `Host` type stays strict).
 */
export type PublicHost = {
  slug: string;
  name: string;
  nameArabic: string | null;
  story: string;
  topics: string[];
  photo: string | null;
  order: number;
};

/** A video as learners see it: the file-shaped video plus the one thumbnail it shows (absent for file-only content). */
export type LearnerVideo = Video & { access: "free" | "full"; thumbnail?: ResolvedThumbnail };

type VideoRow = {
  /** With the thumbnail fields, lets the row carry its resolved thumbnail. */
  id?: string;
  thumbnails?: readonly ThumbnailRow[];
  thumbnailMoment?: number | null;
  thumbnailVersion?: number;
  slug: string;
  title: string;
  titleArabic: string | null;
  level: number;
  topic: string;
  durationSeconds: number;
  playbackId: string | null;
  sample: boolean;
  host: { slug: string };
};

/** A row as the database returns it: drafts have no level, topic or length yet. */
type MaybeVideoRow = Omit<VideoRow, "level" | "topic" | "durationSeconds"> & {
  level: number | null;
  topic: string | null;
  durationSeconds: number | null;
};

/**
 * The learner shape of a row, or null when it lacks a level, topic or length. `access` is derived from the free set by the caller (never stored). Only Approved rows reach learners and the
 * owner sets those before approving, so a null here is a data problem: the row is skipped and logged (its slug only)
 * rather than crash a page.
 */
export function toVideoOrNull(row: MaybeVideoRow, access: "free" | "full"): LearnerVideo | null {
  const { level, topic, durationSeconds } = row;
  if (level === null || topic === null || durationSeconds === null) {
    console.error("[content] an approved video is missing its level, topic or length and is hidden", { slug: row.slug });
    return null;
  }
  return toVideo({ ...row, level, topic, durationSeconds }, access);
}

export function toVideo(row: VideoRow, access: "free" | "full"): LearnerVideo {
  return {
    ...(row.sample ? { sample: true } : {}),
    title: row.title,
    ...(row.titleArabic ? { titleArabic: row.titleArabic } : {}),
    slug: row.slug,
    // The level is 1 to 7 and the topic is checked against the taxonomy when a video is written.
    level: row.level,
    topic: row.topic as TopicSlug,
    host: row.host.slug,
    durationSeconds: row.durationSeconds,
    access,
    ...(row.playbackId ? { playbackId: row.playbackId } : {}),
    ...(row.id ? { thumbnail: resolveForVideo({ ...row, id: row.id }) } : {}),
  };
}

type HostRow = {
  slug: string;
  name: string;
  nameArabic: string | null;
  story: string;
  topics: string[];
  photo: string | null;
  order: number;
};

export function toHost(row: HostRow): PublicHost {
  return {
    slug: row.slug,
    name: row.name,
    nameArabic: row.nameArabic,
    story: row.story,
    topics: row.topics,
    photo: row.photo,
    order: row.order,
  };
}

type SegmentRow = {
  position: number;
  start: number;
  end: number;
  script: string;
  transliteration: string | null;
  english: string | null;
};

/** Transcript lines in playback order. */
export function toTranscriptLines(rows: readonly SegmentRow[]): TranscriptLine[] {
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .map((r) => ({
      start: r.start,
      end: r.end,
      script: r.script,
      transliteration: r.transliteration,
      english: r.english,
    }));
}

type GlossaryRow = {
  entryKey: string;
  word: string;
  base: string;
  transliteration: string;
  english: string;
  audio: string | null;
};

export function toGlossaryEntry(row: GlossaryRow): GlossaryEntry {
  return {
    id: row.entryKey,
    word: row.word,
    base: row.base,
    transliteration: row.transliteration,
    english: row.english,
    ...(row.audio ? { audio: row.audio } : {}),
  };
}
