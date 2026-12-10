import type { Actor } from "@/lib/roles/actor";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { LEVEL_COUNT, validateThresholds, type Thresholds, type ThresholdProblem } from "./rules";

// Level thresholds (spec 017): seven hour thresholds per language, editable only by an owner. Each edit is recorded with who
// and when. The store is passed in, so the rules are tested without a database.

export interface LevelsStore {
  /** The stored thresholds for L1 to L7 in order, or null when the language has none (or fewer than seven). */
  read(languageCode: string): Promise<number[] | null>;
  /** Replaces the seven rows and appends the change record, in one transaction. */
  replace(input: { languageCode: string; thresholds: number[]; byId: string; at: Date }): Promise<void>;
  /** The latest change for the language, for "last changed by". */
  lastChange(languageCode: string): Promise<{ at: Date; byName: string | null } | null>;
  /** Whether the language is marked available (it then needs all seven). */
  isAvailable(languageCode: string): boolean;
}

export type UpdateResult = { ok: true } | { ok: false; reason: ThresholdProblem | "unknown-language" };

export function createLevelsService(store: LevelsStore, now: () => Date = () => new Date()) {
  /** What learners see: anyone may read the thresholds (they are public estimates). */
  async function getLevels(languageCode: string): Promise<Thresholds | null> {
    const rows = await store.read(languageCode);
    return rows && rows.length === LEVEL_COUNT ? rows : null;
  }

  async function updateLevels(actor: Actor | null | undefined, input: { languageCode: string; thresholds: readonly unknown[] }): Promise<UpdateResult> {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    const checked = validateThresholds(input.thresholds);
    if (!checked.ok) return { ok: false, reason: checked.problem };
    // An available language must keep all seven rows; the validation above already guarantees seven values.
    await store.replace({ languageCode: input.languageCode, thresholds: checked.thresholds, byId: actor.id, at: now() });
    return { ok: true };
  }

  async function lastChange(actor: Actor | null | undefined, languageCode: string) {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    return store.lastChange(languageCode);
  }

  return { getLevels, updateLevels, lastChange };
}
