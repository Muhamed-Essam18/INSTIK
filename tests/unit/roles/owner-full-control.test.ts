import { describe, expect, it } from "vitest";
import { createHealthService } from "@/lib/health/service";
import { createLegalService } from "@/lib/legal/service";
import { createLevelsService } from "@/lib/levels/service";
import { createOrderService } from "@/lib/review/order";
import { createPrivacyService } from "@/lib/privacy/service";
import { ForbiddenError } from "@/lib/roles/forbidden";
import type { Actor } from "@/lib/roles/actor";
import { creatorActor, learnerActor, owner, setupEarnings } from "../../helpers/earnings-memory";
import { setupGrants } from "../../helpers/grants-memory";
import { setupRequests } from "../../helpers/requests-memory";
import { setupReview, video } from "../../helpers/review-memory";

// Spec 17 FR-024a: owners have full control over everything the product manages, and every owner-only action is checked on the server.
// This is the audit: each capability below is called as an owner (it works) and as a learner, a creator and nobody (it is refused).
// Content status and classification, review decisions, taking a video off the site, order, levels, legal pages, access grants, earnings,
// content requests, health and accounts are covered here; creators and invitations have their own role tests (creator/pause-access,
// invites, creators service tests).

const noop = async () => undefined;
const T = [0, 40, 120, 240, 480, 800, 1200];

type Capability = { name: string; run: (actor: Actor | null) => Promise<unknown> };

function capabilities(): Capability[] {
  const review = setupReview({ videos: [video({ id: "v1", status: "APPROVED" })] });
  const reviewInReview = setupReview({ videos: [video({ id: "v2", status: "IN_REVIEW" })] });
  const requests = setupRequests();
  const grants = setupGrants({ accounts: [{ id: "u1", email: "u1@x.com", name: "U1", manualAccessAt: null, subscription: null } as never] });
  const earnings = setupEarnings();
  const levels = createLevelsService({ read: async () => T, replace: noop, lastChange: async () => null, isAvailable: () => true });
  const legal = createLegalService({ read: async () => null, write: noop });
  const order = createOrderService({ live: async () => [], write: noop });
  const health = createHealthService({ env: {}, pingDatabase: async () => true, lastWebhookSeen: async () => ({ STRIPE: null, MUX: null }), lastEmailSent: async () => null });
  const privacy = createPrivacyService({
    store: { search: async () => [], getAccount: async () => null, getSubject: async () => null, exportData: async () => null, deleteLearner: noop, tombstoneCreator: noop },
    gateways: { cancelSubscription: noop, deleteVideoAsset: noop, deleteBlob: noop },
    isOwnerEmail: () => false,
  });
  return [
    { name: "decide on a video in review", run: (a) => reviewInReview.service.decide(a, { videoId: "v2", decision: "approve" }) },
    { name: "set a video's stage", run: (a) => reviewInReview.service.setClassification(a, { videoId: "v2", level: 3 }) },
    { name: "take a live video off the site", run: (a) => review.service.takeOffSite(a, { videoId: "v1" }) },
    { name: "reorder a stage's videos", run: (a) => order.reorderLevel(a, { languageCode: "arz", level: 1, orderedVideoIds: [] }) },
    { name: "edit the level thresholds", run: (a) => levels.updateLevels(a, { languageCode: "arz", thresholds: T }) },
    { name: "edit a legal page", run: (a) => legal.saveLegalPage(a, { kind: "TERMS", body: "x", approved: false }) },
    { name: "give or remove full access by hand", run: (a) => grants.service.grantAccess(a, { email: "u1@x.com", reason: "TESTING" }) },
    { name: "see the earnings months", run: (a) => earnings.service.listMonths(a) },
    { name: "write a content request", run: (a) => requests.service.createRequest(a, { level: 1, topic: "food", text: "A request." }) },
    { name: "see the health page", run: (a) => health.health(a) },
    { name: "search and open accounts", run: (a) => privacy.searchAccounts(a, "ann") },
    { name: "delete any account", run: (a) => privacy.deleteAccount(a, { targetUserId: "x", confirm: "delete" }) },
  ];
}

describe("owner full control (FR-024a)", () => {
  it("every owner capability works for an owner and is refused for a learner, a creator and nobody", async () => {
    for (const cap of capabilities()) {
      await expect(cap.run(owner), `${cap.name} as owner`).resolves.not.toThrow();
      for (const [who, actor] of [["learner", learnerActor], ["creator", creatorActor()], ["nobody", null]] as const) {
        await expect(cap.run(actor), `${cap.name} as ${who}`).rejects.toBeInstanceOf(ForbiddenError);
      }
    }
  });
});
