import { describe, expect, it } from "vitest";
import { createOrderService, type OrderStore, type OrderedVideo } from "@/lib/review/order";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { creatorActor, learnerActor, owner } from "../../helpers/earnings-memory";

const v = (id: string): OrderedVideo => ({ id, title: id, slug: id });

function memory() {
  const levels: Record<string, OrderedVideo[]> = { "arz:1": [v("a"), v("b"), v("c"), v("d")], "arz:3": [v("x"), v("y")] };
  let writes = 0;
  const store: OrderStore = {
    live: async (code, level) => [...(levels[`${code}:${level}`] ?? [])],
    write: async (code, level, ids) => {
      writes++;
      const byId = new Map((levels[`${code}:${level}`] ?? []).map((x) => [x.id, x]));
      levels[`${code}:${level}`] = ids.map((id) => byId.get(id)!);
    },
  };
  return { store, levels, writes: () => writes };
}

describe("reorderLevel", () => {
  it("lets an owner reorder, and the first three become the free ones", async () => {
    const m = memory();
    const s = createOrderService(m.store);
    expect(await s.reorderLevel(owner, { languageCode: "arz", level: 1, orderedVideoIds: ["d", "c", "b", "a"] })).toEqual({ ok: true });
    expect(m.levels["arz:1"].map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
  });

  it("refuses a creator, a learner and no one", async () => {
    const s = createOrderService(memory().store);
    const input = { languageCode: "arz", level: 1, orderedVideoIds: ["a", "b", "c", "d"] };
    await expect(s.reorderLevel(creatorActor(), input)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.reorderLevel(learnerActor, input)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.reorderLevel(null, input)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.list(creatorActor(), "arz", 1)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects duplicate ids and writes nothing", async () => {
    const m = memory();
    const r = await createOrderService(m.store).reorderLevel(owner, { languageCode: "arz", level: 1, orderedVideoIds: ["a", "a", "b", "c"] });
    expect(r).toEqual({ ok: false, reason: "duplicate" });
    expect(m.writes()).toBe(0);
  });

  it("rejects missing ids, ids from another stage and unknown ids", async () => {
    const m = memory();
    const s = createOrderService(m.store);
    expect(await s.reorderLevel(owner, { languageCode: "arz", level: 1, orderedVideoIds: ["a", "b"] })).toEqual({ ok: false, reason: "changed" });
    expect(await s.reorderLevel(owner, { languageCode: "arz", level: 1, orderedVideoIds: ["a", "b", "c", "x"] })).toEqual({ ok: false, reason: "changed" });
    expect(await s.reorderLevel(owner, { languageCode: "arz", level: 1, orderedVideoIds: ["a", "b", "c", "nope"] })).toEqual({ ok: false, reason: "changed" });
    expect(m.writes()).toBe(0);
  });

  it("rejects a bad stage number", async () => {
    const r = await createOrderService(memory().store).reorderLevel(owner, { languageCode: "arz", level: 9, orderedVideoIds: [] });
    expect(r).toEqual({ ok: false, reason: "invalid" });
  });

  it("last save wins when two owners save the same set", async () => {
    const m = memory();
    const s = createOrderService(m.store);
    await s.reorderLevel(owner, { languageCode: "arz", level: 1, orderedVideoIds: ["b", "a", "c", "d"] });
    await s.reorderLevel(owner, { languageCode: "arz", level: 1, orderedVideoIds: ["c", "d", "a", "b"] });
    expect(m.levels["arz:1"].map((x) => x.id)).toEqual(["c", "d", "a", "b"]);
  });
});
