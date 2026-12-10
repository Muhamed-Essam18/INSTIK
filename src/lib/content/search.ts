import { normalizeForSearch } from "../text/normalize";
import type { ResolvedThumbnail } from "../thumbnails/rules";
import type { LevelNumber } from "../levels/rules";
import type { TopicSlug } from "./taxonomy";

/** What the Library needs about a video; plain data so it can cross to the client component. */
export type LibraryVideo = {
  slug: string;
  title: string;
  level: LevelNumber;
  levelName: string;
  topic: TopicSlug;
  minutes: number;
  hostName: string;
  hostSlug: string;
  /** Normalised title, Arabic title and host names, for search only. */
  searchKey: string;
  watched: boolean;
  /** Derived from the free set (first 3 of each level by the owner's order): free, or full access. */
  access: "free" | "full";
  /** The one picture this video shows, worked out on the server (spec 013); absent in the static list, which shows the placeholder. */
  thumbnail?: ResolvedThumbnail;
  /** Set on the server for a learner without access to this video; absent in the static list. */
  locked?: boolean;
};

export type LibraryFilters = { level: LevelNumber; topic: TopicSlug | null; query: string };

export const isSearching = (query: string): boolean => normalizeForSearch(query) !== "";

/**
 * A non-empty search looks across all levels and topics (every term must match);
 * otherwise the selected level and topic apply.
 */
export function filterVideos(videos: readonly LibraryVideo[], { level, topic, query }: LibraryFilters): LibraryVideo[] {
  const terms = normalizeForSearch(query).split(" ").filter(Boolean);
  if (terms.length > 0) return videos.filter((v) => terms.every((t) => v.searchKey.includes(t)));
  return videos.filter((v) => v.level === level && (topic === null || v.topic === topic));
}
