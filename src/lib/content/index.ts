import "server-only";
import { db } from "@/lib/db";
import { getLanguageBySlug } from "@/lib/languages";
import { freeIdsFor } from "@/lib/access/store";
import { accessOf } from "@/lib/access/free-set";
import { learnerThumbnails } from "@/lib/thumbnails/select";
import { buildGlossaryIndex, linkWords, type GlossaryIndex } from "./glossary-link";
import { toGlossaryEntry, toHost, toTranscriptLines, toVideoOrNull, type LearnerVideo, type PublicHost } from "./mappers";
import type { Glossary } from "./schema";
import type { TranscriptLine, TranscriptView } from "./transcript";

// What learners see. Every video read here goes through `approvedOnly`, and no function takes a status, so a video that
// is not Approved cannot be returned by this module, and asking for one gives the same answer as a missing video.
// Creator and owner reads live in creator-reads.ts and need an acting user.

/** The one filter every learner-facing video query uses (constitution VIII). A soft-deleted video is never shown either. */
export const approvedOnly = { status: "APPROVED", deletedAt: null } as const;

type VideoRowIn = Parameters<typeof toVideoOrNull>[0] & { id: string };
/** Maps rows to learner videos, leaving out any row that cannot be shown. Access comes from the derived free set. */
const toVideos = (rows: readonly VideoRowIn[], free: ReadonlySet<string>): LearnerVideo[] =>
  rows.flatMap((row) => toVideoOrNull(row, accessOf(free, row.id)) ?? []);

/** Languages are addressed by slug in URLs and stored by code; an unknown slug has no content. */
const codeOf = (slug: string): string | undefined => getLanguageBySlug(slug)?.code;

/** Library order: by level, then the owner's order inside the level (the order the free set follows), then title. */
const byLevelThenOrder = (order: ReadonlyMap<string, number>) => (a: LearnerVideo, b: LearnerVideo) =>
  a.level - b.level || (order.get(a.slug) ?? 0) - (order.get(b.slug) ?? 0) || a.title.localeCompare(b.title);
const orderOf = (rows: readonly { slug: string; levelOrder: number }[]) => new Map(rows.map((r) => [r.slug, r.levelOrder]));

const withHost = { host: { select: { slug: true } }, ...learnerThumbnails } as const;

export async function getVideos(language: string): Promise<LearnerVideo[]> {
  const languageCode = codeOf(language);
  if (!languageCode) return [];
  const [rows, free] = await Promise.all([
    db().video.findMany({ where: { languageCode, ...approvedOnly }, include: withHost }),
    freeIdsFor(languageCode),
  ]);
  return toVideos(rows, free).sort(byLevelThenOrder(orderOf(rows)));
}

/** What the frame route needs for one Approved video, or null for anything else (a missing video and a hidden one look the same). */
export async function getVideoForFrame(videoId: string) {
  return db().video.findFirst({
    where: { id: videoId, ...approvedOnly },
    select: { id: true, languageCode: true, playbackId: true, durationSeconds: true, thumbnailMoment: true },
  });
}

export async function getVideo(language: string, slug: string): Promise<LearnerVideo | undefined> {
  const languageCode = codeOf(language);
  if (!languageCode) return undefined;
  const row = await db().video.findFirst({ where: { languageCode, slug, ...approvedOnly }, include: withHost });
  if (!row) return undefined;
  return toVideoOrNull(row, accessOf(await freeIdsFor(languageCode), row.id)) ?? undefined;
}

/**
 * The hosts list: imported hosts, and creators who have at least one Approved video. Only the list is filtered;
 * `getHost` opens any host so a new creator's page works before their first video is approved.
 */
export async function getHosts(language: string): Promise<PublicHost[]> {
  const languageCode = codeOf(language);
  if (!languageCode) return [];
  const rows = await db().host.findMany({
    where: { languageCode, OR: [{ userId: null }, { videos: { some: approvedOnly } }] },
    orderBy: { order: "asc" },
  });
  return rows.map(toHost);
}

export async function getHost(language: string, slug: string): Promise<PublicHost | undefined> {
  const languageCode = codeOf(language);
  if (!languageCode) return undefined;
  const row = await db().host.findUnique({ where: { languageCode_slug: { languageCode, slug } } });
  return row ? toHost(row) : undefined;
}

export async function getVideosByHost(language: string, hostSlug: string): Promise<LearnerVideo[]> {
  const languageCode = codeOf(language);
  if (!languageCode) return [];
  const [rows, free] = await Promise.all([
    db().video.findMany({ where: { languageCode, host: { slug: hostSlug }, ...approvedOnly }, include: withHost }),
    freeIdsFor(languageCode),
  ]);
  return toVideos(rows, free).sort(byLevelThenOrder(orderOf(rows)));
}

export async function getTranscript(language: string, videoSlug: string): Promise<TranscriptLine[] | undefined> {
  const languageCode = codeOf(language);
  if (!languageCode) return undefined;
  const row = await db().video.findFirst({
    where: { languageCode, slug: videoSlug, ...approvedOnly },
    select: { segments: { orderBy: { position: "asc" } } },
  });
  if (!row || row.segments.length === 0) return undefined;
  return toTranscriptLines(row.segments);
}

export async function getGlossary(language: string): Promise<Glossary> {
  const languageCode = codeOf(language);
  if (!languageCode) return { entries: [] };
  const rows = await db().glossaryEntry.findMany({ where: { languageCode }, orderBy: { entryKey: "asc" } });
  return { entries: rows.map(toGlossaryEntry) };
}

// The glossary index is rebuilt only when the entries change (checked by their count and last entry).
const glossaryIndexes = new Map<string, { stamp: string; index: GlossaryIndex }>();

function glossaryIndex(language: string, glossary: Glossary): GlossaryIndex {
  const last = glossary.entries.at(-1);
  const stamp = `${glossary.entries.length}:${last?.id ?? ""}:${last?.word ?? ""}`;
  const cached = glossaryIndexes.get(language);
  if (cached?.stamp === stamp) return cached.index;
  const { index } = buildGlossaryIndex(glossary.entries); // ambiguity is refused when the glossary is imported
  glossaryIndexes.set(language, { stamp, index });
  return index;
}

/** The transcript with each Arabic line split into plain and glossary-linked segments, or undefined without a transcript. */
export async function getTranscriptView(language: string, videoSlug: string): Promise<TranscriptView | undefined> {
  const lines = await getTranscript(language, videoSlug);
  if (!lines) return undefined;
  const glossary = await getGlossary(language);
  const index = glossaryIndex(language, glossary);
  const byId = new Map(glossary.entries.map((e) => [e.id, e]));
  const entries: TranscriptView["entries"] = {};
  const view = lines.map((line) => {
    const segments = linkWords(line.script, index);
    for (const { entryId } of segments) {
      if (!entryId || entries[entryId]) continue;
      const entry = byId.get(entryId)!;
      entries[entryId] = { word: entry.word, transliteration: entry.transliteration, english: entry.english, audio: entry.audio };
    }
    return { start: line.start, end: line.end, segments, transliteration: line.transliteration, english: line.english };
  });
  return { lines: view, entries };
}

/**
 * What the public preview page shows for a LIVE video (spec 017, FR-049): the video, its description and its host. Anything that is not
 * live answers undefined, the same as a missing video. No playback id or token is ever part of the answer.
 */
export async function getVideoPreview(language: string, slug: string): Promise<{ video: Omit<LearnerVideo, "playbackId">; description: string | null; host: PublicHost } | undefined> {
  const languageCode = codeOf(language);
  if (!languageCode) return undefined;
  const row = await db().video.findFirst({ where: { languageCode, slug, ...approvedOnly }, include: withHost });
  if (!row) return undefined;
  const video = toVideoOrNull(row, accessOf(await freeIdsFor(languageCode), row.id));
  if (!video) return undefined;
  const host = await getHost(language, video.host);
  if (!host) return undefined; // every video shows its host
  const { playbackId: _playbackId, ...safe } = video;
  void _playbackId;
  return { video: safe, description: row.description, host };
}
