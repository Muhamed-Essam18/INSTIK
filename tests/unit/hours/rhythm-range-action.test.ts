import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireLearner: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireLearner: mocks.requireLearner }));
vi.mock("@/lib/db", () => ({ db: () => ({ user: { update: mocks.update } }) }));
vi.mock("@/lib/hours/service", async (original) => ({ ...(await original<object>()) }));

import { saveRhythmRange } from "@/lib/hours/settings-actions";

beforeEach(() => {
  mocks.requireLearner.mockReset().mockResolvedValue({ id: "u1" });
  mocks.update.mockReset().mockResolvedValue({});
});

describe("saveRhythmRange", () => {
  it.each(["1w", "1m", "3m", "6m"])("saves %s for the signed-in learner only", async (range) => {
    expect(await saveRhythmRange({ range })).toEqual({ ok: true });
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { rhythmRange: range } });
  });

  it.each([{ range: "2w" }, { range: "" }, { range: 3 }, {}, { range: "3m", userId: "u2" }, null, "3m", undefined])(
    "rejects %j without touching the database",
    async (raw) => {
      expect(await saveRhythmRange(raw)).toEqual({ ok: false, code: "invalid" });
      expect(mocks.update).not.toHaveBeenCalled();
      expect(mocks.requireLearner).not.toHaveBeenCalled();
    },
  );

  it("needs a learner", async () => {
    mocks.requireLearner.mockRejectedValue(new Error("redirect"));
    await expect(saveRhythmRange({ range: "1w" })).rejects.toThrow("redirect");
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
