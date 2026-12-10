import { describe, expect, it } from "vitest";
import { PLACEHOLDERS } from "@/lib/legal/placeholders";
import { MAX_LEGAL_BODY, createLegalService, type LegalStore, type StoredLegal } from "@/lib/legal/service";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { creatorActor, learnerActor, owner } from "../../helpers/earnings-memory";

function memory() {
  const rows = new Map<string, StoredLegal>();
  const store: LegalStore = {
    read: async (k) => rows.get(k) ?? null,
    write: async ({ kind, body, approved, byId, at }) => void rows.set(kind, { body, approved, updatedAt: at, updatedBy: byId }),
  };
  return { rows, store };
}
const at = new Date("2026-12-09T10:00:00Z");

describe("legal pages", () => {
  it("shows the marked placeholder when nothing is saved or the saved text is empty", async () => {
    const m = memory();
    const s = createLegalService(m.store, () => at);
    const first = await s.getLegalPage("PRIVACY");
    expect(first).toMatchObject({ body: PLACEHOLDERS.PRIVACY, draft: true, placeholder: true, updatedAt: null });
    await s.saveLegalPage(owner, { kind: "PRIVACY", body: "   ", approved: true });
    expect(await s.getLegalPage("PRIVACY")).toMatchObject({ placeholder: true, draft: true });
  });

  it("shows saved text as a draft until it is approved, then without the notice", async () => {
    const s = createLegalService(memory().store, () => at);
    await s.saveLegalPage(owner, { kind: "TERMS", body: "## Terms\nOurs.", approved: false });
    expect(await s.getLegalPage("TERMS")).toMatchObject({ body: "## Terms\nOurs.", draft: true, placeholder: false });
    await s.saveLegalPage(owner, { kind: "TERMS", body: "## Terms\nOurs.", approved: true });
    expect(await s.getLegalPage("TERMS")).toMatchObject({ draft: false, updatedAt: at });
  });

  it("only owners edit; anyone reads", async () => {
    const s = createLegalService(memory().store);
    await expect(s.saveLegalPage(creatorActor(), { kind: "TERMS", body: "x", approved: false })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.saveLegalPage(learnerActor, { kind: "TERMS", body: "x", approved: false })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.saveLegalPage(null, { kind: "TERMS", body: "x", approved: false })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.getForEditing(learnerActor, "TERMS")).rejects.toBeInstanceOf(ForbiddenError);
    expect((await s.getLegalPage("IMPRINT")).title).toBe("Imprint and contact");
  });

  it("refuses an unknown page and a text over the limit", async () => {
    const s = createLegalService(memory().store);
    expect(await s.saveLegalPage(owner, { kind: "COOKIES", body: "x", approved: false })).toEqual({ ok: false, reason: "invalid-kind" });
    expect(await s.saveLegalPage(owner, { kind: "TERMS", body: "x".repeat(MAX_LEGAL_BODY + 1), approved: false })).toEqual({ ok: false, reason: "too-long" });
  });

  it("records who saved it", async () => {
    const m = memory();
    await createLegalService(m.store, () => at).saveLegalPage(owner, { kind: "REFUNDS", body: "Text", approved: false });
    expect(m.rows.get("REFUNDS")?.updatedBy).toBe(owner.id);
  });

  it("the refund placeholder matches what billing does today: cancel any time, access until the end of the period, no part refund", () => {
    expect(PLACEHOLDERS.REFUNDS).toMatch(/cancel at any time/i);
    expect(PLACEHOLDERS.REFUNDS).toMatch(/end of the period/i);
    expect(PLACEHOLDERS.REFUNDS).toMatch(/do not refund part/i);
  });
});
