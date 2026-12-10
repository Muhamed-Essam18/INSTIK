/**
 * Other videos at the same level as `currentSlug`, in library order starting after it and wrapping around.
 * `videos` is the whole library in order. At most `limit` (three by default); empty for an unknown slug.
 */
export function getUpNext<T extends { slug: string; level: number }>(
  videos: readonly T[],
  currentSlug: string,
  limit = 3,
): T[] {
  const at = videos.findIndex((video) => video.slug === currentSlug);
  if (at < 0) return [];
  const level = videos[at].level;
  const rotated = [...videos.slice(at + 1), ...videos.slice(0, at)];
  return rotated.filter((video) => video.level === level).slice(0, limit);
}
