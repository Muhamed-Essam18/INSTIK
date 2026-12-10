import { describe, expect, it } from "vitest";
import { createLevelsService, type LevelsStore } from "@/lib/levels/service";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { creatorActor, learnerActor, owner } from "../../helpers/earnings-memory";

const T = [0, 40, 120, 240, 480, 800, 1200];

function memory() {
  let rows: number[] | null = [...T];
  const changes: { byId: string }[] = [];
  const store: LevelsStore = {
    read: async () => (rows ? [...rows] : null),
    replace: async ({ thresholds, byId }) => { rows = [...thresholds]; changes.push({ byId }); },
    lastChange: async () => null,
    isAvailable: () => true,
  };
  return { store, changes, get rows() { return rows; } };
}

describe("levels service", () => {
  it("lets an owner save valid thresholds and records who", async () => {
    const m = memory();
    const s = createLevelsService(m.store);
    expect(await s.updateLevels(owner, { languageCode: "arz", thresholds: [0, 50, 130, 250, 500, 900, 1300] })).toEqual({ ok: true });
    expect(m.rows).toEqual([0, 50, 130, 250, 500, 900, 1300]);
    expect(m.changes).toEqual([{ byId: owner.id }]);
  });
  it("refuses invalid thresholds and keeps the old ones", async () => {
    const m = memory();
    const s = createLevelsService(m.store);
    expect(await s.updateLevels(owner, { languageCode: "arz", thresholds: [0, 40, 40, 240, 480, 800, 1200] })).toEqual({ ok: false, reason: "not-increasing" });
    expect(m.rows).toEqual(T);
  });
  it("refuses a creator, a learner and no one", async () => {
    const s = createLevelsService(memory().store);
    await expect(s.updateLevels(creatorActor(), { languageCode: "arz", thresholds: T })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.updateLevels(learnerActor, { languageCode: "arz", thresholds: T })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.updateLevels(null, { languageCode: "arz", thresholds: T })).rejects.toBeInstanceOf(ForbiddenError);
  });
  it("reads null when a language has fewer than seven rows", async () => {
    const m = memory();
    const s = createLevelsService({ ...m.store, read: async () => [0, 40] });
    expect(await s.getLevels("arz")).toBeNull();
    expect(await createLevelsService(m.store).getLevels("arz")).toEqual(T);
  });
});
