// Free access is derived, never stored (constitution VIII, spec 017): the first three live videos of each level, by that
// level's video order, are free. Pure. Every other video needs Full access.

export const FREE_PER_LEVEL = 3;

export type FreeSetVideo = {
  id: string;
  languageCode: string;
  level: number | null;
  levelOrder: number;
  /** Approved and not deleted or removed. Only live videos count and only live videos can be free. */
  live: boolean;
};

/** The ids of the free videos. Ties on `levelOrder` are broken by id, so the answer is always the same. */
export function freeSet(videos: readonly FreeSetVideo[]): Set<string> {
  const groups = new Map<string, FreeSetVideo[]>();
  for (const v of videos) {
    if (!v.live || v.level === null) continue;
    const key = `${v.languageCode}:${v.level}`;
    const list = groups.get(key);
    if (list) list.push(v);
    else groups.set(key, [v]);
  }
  const free = new Set<string>();
  for (const list of groups.values()) {
    list.sort((a, b) => a.levelOrder - b.levelOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const v of list.slice(0, FREE_PER_LEVEL)) free.add(v.id);
  }
  return free;
}

export const accessOf = (free: ReadonlySet<string>, id: string): "free" | "full" => (free.has(id) ? "free" : "full");
