import type { Actor } from "@/lib/roles/actor";
import { ForbiddenError } from "@/lib/roles/forbidden";

// Data download and account deletion (spec 017, GDPR). The rules live here and the database and the outside services are passed in,
// so they are tested without either.
//
// Deletion rules (research R7 to R10):
// - A learner deletes their own account. Stripe is the payment record: the subscription is cancelled FIRST, our link to the Stripe
//   customer is cleared, and the Stripe customer is never deleted (invoices are kept for accounting).
// - A creator or an owner account cannot be deleted by its holder here; an owner deletes it on request. A deleted creator becomes a
//   tombstone: no email, no name, videos taken off the site. Earnings, payouts, counted views and closed months are never written.
// - An owner account (an email in OWNER_EMAILS) is never deleted here: removing it from the list is how ownership ends.
// - Each deletion leaves one record without any identity (who kind, role, when).

export type SubjectRole = "LEARNER" | "CREATOR";

export type Subject = {
  id: string;
  email: string;
  role: SubjectRole;
  deletedAt: Date | null;
  subscription: { stripeSubscriptionId: string; status: string } | null;
  /** Only for a creator. */
  creator: { videosInReview: number; unpaidCents: number; muxAssetIds: string[]; blobUrls: string[] } | null;
};

export type ExportData = Record<string, unknown>;

export type AccountRow = { id: string; email: string; name: string | null; role: SubjectRole; createdAt: Date; paused: boolean };

export interface PrivacyStore {
  /** Accounts whose email or name contains the text (at most 20, deleted accounts left out). */
  search(query: string): Promise<AccountRow[]>;
  /** One account for the owner's account page. */
  getAccount(userId: string): Promise<AccountRow | null>;
  getSubject(userId: string): Promise<Subject | null>;
  exportData(userId: string): Promise<ExportData | null>;
  /** One transaction: grant history, learner rows, link to the Stripe customer, waitlist entries, the account itself, and the deletion record. */
  deleteLearner(input: { userId: string; email: string; kind: "SELF" | "OWNER"; role: SubjectRole }): Promise<void>;
  /** One transaction: the account becomes a tombstone, videos are REMOVED, learner rows go, and the deletion record is written. Returns nothing about earnings (never touched). */
  tombstoneCreator(input: { userId: string; email: string; kind: "SELF" | "OWNER"; role: SubjectRole }): Promise<void>;
}

export interface PrivacyGateways {
  /** Cancels a Stripe subscription right away. A subscription that is already gone counts as cancelled. Throws when Stripe cannot be reached. */
  cancelSubscription(stripeSubscriptionId: string): Promise<void>;
  /** Deletes a video asset at the host. Best effort. */
  deleteVideoAsset(assetId: string): Promise<void>;
  /** Deletes stored pictures (host photo, video thumbnails) from the image store. Best effort. */
  deleteBlob(url: string): Promise<void>;
}

export type Warning = "videos-in-review" | "unpaid-earnings";

export type DeleteResult =
  | { ok: true; muxCleanupFailed: number; blobCleanupFailed: number }
  | { ok: false; reason: "not-found" | "confirm-word" | "creator-self" | "owner-account" | "billing-unavailable" }
  | { ok: false; reason: "needs-confirmation"; warnings: Warning[] };

export const CONFIRM_WORD = "delete";
const ACTIVE = new Set(["ACTIVE", "TRIALING", "PAST_DUE", "INCOMPLETE", "UNPAID", "PAUSED"]);

export function createPrivacyService(deps: { store: PrivacyStore; gateways: PrivacyGateways; isOwnerEmail: (email: string) => boolean; log?: (event: string) => void }) {
  const { store, gateways } = deps;

  function canActOn(actor: Actor | null | undefined, targetUserId: string) {
    if (!actor) throw new ForbiddenError();
    if (actor.role === "owner") return "OWNER" as const;
    if (actor.id === targetUserId) return "SELF" as const;
    throw new ForbiddenError(); // never another person's data
  }

  /** The data of one account. Self, or any account for an owner. Only the person's own rows: no other learner's data, no payment records. */
  async function exportData(actor: Actor | null | undefined, targetUserId: string): Promise<ExportData | null> {
    canActOn(actor, targetUserId);
    const subject = await store.getSubject(targetUserId);
    if (!subject || subject.deletedAt) return null;
    return store.exportData(targetUserId);
  }

  async function warningsFor(userId: string): Promise<{ subject: Subject; warnings: Warning[] } | null> {
    const subject = await store.getSubject(userId);
    if (!subject || subject.deletedAt) return null;
    const warnings: Warning[] = [];
    if (subject.creator && subject.creator.videosInReview > 0) warnings.push("videos-in-review");
    if (subject.creator && subject.creator.unpaidCents > 0) warnings.push("unpaid-earnings");
    return { subject, warnings };
  }

  /** What an owner is warned about before deleting this account (nothing for a learner). */
  async function previewDeletion(actor: Actor | null | undefined, targetUserId: string) {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    return warningsFor(targetUserId);
  }

  async function deleteAccount(
    actor: Actor | null | undefined,
    input: { targetUserId: string; confirm: string; acknowledgeWarnings?: boolean },
  ): Promise<DeleteResult> {
    const kind = canActOn(actor, input.targetUserId);
    const found = await warningsFor(input.targetUserId);
    if (!found) return { ok: false, reason: "not-found" };
    const { subject, warnings } = found;

    if (deps.isOwnerEmail(subject.email)) return { ok: false, reason: "owner-account" };
    if (kind === "SELF" && subject.role === "CREATOR") return { ok: false, reason: "creator-self" };
    if (input.confirm.trim().toLowerCase() !== CONFIRM_WORD) return { ok: false, reason: "confirm-word" };
    if (warnings.length > 0 && !input.acknowledgeWarnings) return { ok: false, reason: "needs-confirmation", warnings };

    // Stripe first: if the subscription cannot be cancelled, nothing is changed and the person is told plainly.
    if (subject.subscription && ACTIVE.has(subject.subscription.status)) {
      try {
        await gateways.cancelSubscription(subject.subscription.stripeSubscriptionId);
      } catch {
        return { ok: false, reason: "billing-unavailable" };
      }
    }

    const base = { userId: subject.id, email: subject.email, kind, role: subject.role };
    let muxCleanupFailed = 0;
    let blobCleanupFailed = 0;
    if (subject.role === "CREATOR") {
      await store.tombstoneCreator(base);
      for (const assetId of subject.creator?.muxAssetIds ?? []) {
        try {
          await gateways.deleteVideoAsset(assetId);
        } catch {
          muxCleanupFailed++;
          deps.log?.("privacy-mux-cleanup-failed");
        }
      }
      for (const url of subject.creator?.blobUrls ?? []) {
        try {
          await gateways.deleteBlob(url);
        } catch {
          blobCleanupFailed++;
          deps.log?.("privacy-blob-cleanup-failed");
        }
      }
    } else {
      await store.deleteLearner(base);
    }
    return { ok: true, muxCleanupFailed, blobCleanupFailed };
  }

  /** Owner only: find accounts to look at. */
  async function searchAccounts(actor: Actor | null | undefined, query: string): Promise<AccountRow[]> {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    const text = query.trim();
    if (text.length < 2) return [];
    return store.search(text.slice(0, 100));
  }

  async function getAccount(actor: Actor | null | undefined, userId: string): Promise<AccountRow | null> {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    return store.getAccount(userId);
  }

  return { exportData, previewDeletion, deleteAccount, searchAccounts, getAccount };
}
