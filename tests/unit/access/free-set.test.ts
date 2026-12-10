import { describe, expect, it } from "vitest";
import { freeSet, type FreeSetVideo } from "@/lib/access/free-set";

const v = (id: string, level: number | null, levelOrder: number, live = true, languageCode = "arz"): FreeSetVideo => ({ id, languageCode, level, levelOrder, live });
const ids = (s: Set<string>) => [...s].sort();

describe("freeSet", () => {
  it("makes every video free when a level has fewer than three", () => {
    expect(ids(freeSet([v("a", 1, 0), v("b", 1, 1)]))).toEqual(["a", "b"]);
  });
  it("frees exactly the first three of a level, by order", () => {
    const list = [v("a", 1, 0), v("b", 1, 1), v("c", 1, 2), v("d", 1, 3), v("e", 1, 4)];
    expect(ids(freeSet(list))).toEqual(["a", "b", "c"]);
  });
  it("follows a reorder", () => {
    const list = [v("a", 1, 4), v("b", 1, 0), v("c", 1, 1), v("d", 1, 2), v("e", 1, 3)];
    expect(ids(freeSet(list))).toEqual(["b", "c", "d"]);
  });
  it("moves the free set when a free video is removed", () => {
    const list = [v("a", 1, 0, false), v("b", 1, 1), v("c", 1, 2), v("d", 1, 3), v("e", 1, 4)];
    expect(ids(freeSet(list))).toEqual(["b", "c", "d"]);
  });
  it("ignores non-live videos (draft, review, removed)", () => {
    expect(freeSet([v("a", 1, 0, false)]).size).toBe(0);
  });
  it("counts each level and language on its own", () => {
    const list = [v("a", 1, 0), v("b", 2, 0), v("c", 1, 0, true, "xx")];
    expect(ids(freeSet(list))).toEqual(["a", "b", "c"]);
  });
  it("follows a level move", () => {
    const list = [v("a", 2, 0), v("b", 1, 0), v("c", 1, 1), v("d", 1, 2), v("e", 1, 3)];
    expect(ids(freeSet(list))).toEqual(["a", "b", "c", "d"]);
  });
  it("skips videos with no level yet", () => {
    expect(freeSet([v("a", null, 0)]).size).toBe(0);
  });
  it("breaks ties on order by id and is deterministic", () => {
    const list = [v("d", 1, 0), v("c", 1, 0), v("b", 1, 0), v("a", 1, 0)];
    expect(ids(freeSet(list))).toEqual(["a", "b", "c"]);
    expect(ids(freeSet([...list].reverse()))).toEqual(["a", "b", "c"]);
  });
});
