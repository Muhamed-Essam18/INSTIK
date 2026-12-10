import type { Actor } from "@/lib/roles/actor";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { LEGAL_KINDS, LEGAL_TITLES, PLACEHOLDERS, type LegalKind } from "./placeholders";

// The four legal pages (spec 017). Anyone may read them; only an owner may edit. While nothing is saved, or the saved text is empty,
// the clearly marked placeholder is shown. "Approved" is the owner's statement that the text is lawyer-approved: until then the page
// carries the Draft notice even if the text was edited.

export const MAX_LEGAL_BODY = 100_000;

export type StoredLegal = { body: string; approved: boolean; updatedAt: Date; updatedBy: string | null };

export interface LegalStore {
  read(kind: LegalKind): Promise<StoredLegal | null>;
  write(input: { kind: LegalKind; body: string; approved: boolean; byId: string; at: Date }): Promise<void>;
}

export type LegalPageView = {
  kind: LegalKind;
  title: string;
  body: string;
  /** True when the page shows the placeholder or is not yet approved: the Draft notice is shown. */
  draft: boolean;
  /** True when the text is the built-in placeholder (nothing usable saved). */
  placeholder: boolean;
  /** When the text was last saved; null for the placeholder. */
  updatedAt: Date | null;
};

export type SaveResult = { ok: true } | { ok: false; reason: "invalid-kind" | "too-long" };

export function createLegalService(store: LegalStore, now: () => Date = () => new Date()) {
  async function getLegalPage(kind: LegalKind): Promise<LegalPageView> {
    const saved = await store.read(kind);
    const usable = saved !== null && saved.body.trim() !== "";
    return {
      kind,
      title: LEGAL_TITLES[kind],
      body: usable ? saved.body : PLACEHOLDERS[kind],
      draft: !usable || !saved.approved,
      placeholder: !usable,
      updatedAt: usable ? saved.updatedAt : null,
    };
  }

  /** The editor's view: what is saved, the placeholder when nothing is, and who and when. Owner only. */
  async function getForEditing(actor: Actor | null | undefined, kind: LegalKind) {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    const saved = await store.read(kind);
    return { kind, title: LEGAL_TITLES[kind], body: saved && saved.body.trim() !== "" ? saved.body : PLACEHOLDERS[kind], approved: saved?.approved ?? false, updatedAt: saved?.updatedAt ?? null, updatedBy: saved?.updatedBy ?? null };
  }

  async function saveLegalPage(actor: Actor | null | undefined, input: { kind: string; body: string; approved: boolean }): Promise<SaveResult> {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    if (!(LEGAL_KINDS as readonly string[]).includes(input.kind)) return { ok: false, reason: "invalid-kind" };
    if (input.body.length > MAX_LEGAL_BODY) return { ok: false, reason: "too-long" };
    await store.write({ kind: input.kind as LegalKind, body: input.body, approved: input.approved && input.body.trim() !== "", byId: actor.id, at: now() });
    return { ok: true };
  }

  return { getLegalPage, getForEditing, saveLegalPage };
}
