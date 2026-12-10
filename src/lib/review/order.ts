import type { Actor } from "@/lib/roles/actor";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { isLevelNumber } from "@/lib/levels/rules";

// The order of live videos inside a stage (spec 017). The first three live videos of each stage are free, so the order is the
// only control the owner has over free access. Owner-only; the store is passed in so the rules are tested without a database.

export type OrderedVideo = { id: string; title: string; slug: string };

export interface OrderStore {
  /** The live videos of a language and level, in their current order. */
  live(languageCode: string, level: number): Promise<OrderedVideo[]>;
  /** Rewrites the order of exactly these videos as 0, 1, 2 … in one transaction. */
  write(languageCode: string, level: number, orderedIds: string[]): Promise<void>;
}

export type ReorderResult = { ok: true } | { ok: false; reason: "invalid" | "duplicate" | "changed" };

export function createOrderService(store: OrderStore) {
  async function list(actor: Actor | null | undefined, languageCode: string, level: number): Promise<OrderedVideo[]> {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    if (!isLevelNumber(level)) return [];
    return store.live(languageCode, level);
  }

  async function reorderLevel(
    actor: Actor | null | undefined,
    input: { languageCode: string; level: number; orderedVideoIds: readonly string[] },
  ): Promise<ReorderResult> {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    if (!isLevelNumber(input.level) || input.orderedVideoIds.some((id) => typeof id !== "string" || id === "")) return { ok: false, reason: "invalid" };
    if (new Set(input.orderedVideoIds).size !== input.orderedVideoIds.length) return { ok: false, reason: "duplicate" };
    const current = await store.live(input.languageCode, input.level);
    const have = new Set(current.map((v) => v.id));
    // The list must be exactly the live videos of this stage: an id from another stage, an unknown id or a missing one means the page is stale.
    if (input.orderedVideoIds.length !== have.size || !input.orderedVideoIds.every((id) => have.has(id))) return { ok: false, reason: "changed" };
    await store.write(input.languageCode, input.level, [...input.orderedVideoIds]);
    return { ok: true };
  }

  return { list, reorderLevel };
}
