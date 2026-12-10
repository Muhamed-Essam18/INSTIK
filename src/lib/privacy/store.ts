import "server-only";
import { db } from "@/lib/db";
import type { ExportData, PrivacyStore, Subject } from "./service";

// The only place the privacy service touches the database. It never writes an earnings, payout or counted-view row: those tables are
// append-only and keep their rows when an account goes (their link to the account is cleared by the existing ON DELETE SET NULL, or
// kept when the account stays as a tombstone).

const placeholderEmail = (id: string) => `deleted-${id}@invalid.example`;

const accountSelect = { id: true, email: true, name: true, role: true, createdAt: true, pausedAt: true } as const;
const toRow = (u: { id: string; email: string; name: string | null; role: "LEARNER" | "CREATOR"; createdAt: Date; pausedAt: Date | null }) => ({ id: u.id, email: u.email, name: u.name, role: u.role, createdAt: u.createdAt, paused: u.pausedAt !== null });

export const prismaPrivacyStore: PrivacyStore = {
  async search(query) {
    const rows = await db().user.findMany({
      where: { deletedAt: null, OR: [{ email: { contains: query, mode: "insensitive" } }, { name: { contains: query, mode: "insensitive" } }] },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: accountSelect,
    });
    return rows.map(toRow);
  },

  async getAccount(userId) {
    const row = await db().user.findFirst({ where: { id: userId, deletedAt: null }, select: accountSelect });
    return row ? toRow(row) : null;
  },

  async getSubject(userId) {
    const user = await db().user.findUnique({
      where: { id: userId },
      select: {
        id: true, email: true, role: true, deletedAt: true,
        subscription: { select: { stripeSubscriptionId: true, status: true } },
        host: { select: { id: true, photo: true, videos: { where: { deletedAt: null }, select: { status: true, muxAssetId: true, pendingAssetId: true, thumbnails: { select: { url: true } } } } } },
      },
    });
    if (!user) return null;
    let creator: Subject["creator"] = null;
    if (user.role === "CREATOR") {
      const [earned, paid, reversed] = await Promise.all([
        db().creatorEarning.aggregate({ where: { creatorId: userId }, _sum: { earningsCents: true } }),
        db().payout.aggregate({ where: { creatorId: userId, kind: "PAID" }, _sum: { amountCents: true } }),
        db().payout.aggregate({ where: { creatorId: userId, kind: "REVERSAL" }, _sum: { amountCents: true } }),
      ]);
      const unpaid = (earned._sum.earningsCents ?? 0) - ((paid._sum.amountCents ?? 0) - (reversed._sum.amountCents ?? 0));
      const videos = user.host?.videos ?? [];
      creator = {
        videosInReview: videos.filter((v) => v.status === "IN_REVIEW" || v.status === "CHANGES_REQUESTED").length,
        unpaidCents: Math.max(0, unpaid),
        muxAssetIds: videos.flatMap((v) => [v.muxAssetId, v.pendingAssetId]).filter((x): x is string => Boolean(x)),
        blobUrls: [user.host?.photo, ...videos.flatMap((v) => v.thumbnails.map((t) => t.url))].filter((x): x is string => Boolean(x)),
      };
    }
    return {
      id: user.id, email: user.email, role: user.role, deletedAt: user.deletedAt,
      subscription: user.subscription ? { stripeSubscriptionId: user.subscription.stripeSubscriptionId, status: user.subscription.status } : null,
      creator,
    };
  },

  async exportData(userId): Promise<ExportData | null> {
    const user = await db().user.findUnique({
      where: { id: userId },
      select: {
        id: true, name: true, email: true, createdAt: true, timeZone: true, remindersOn: true, hourSound: true, rhythmRange: true, role: true,
        languages: { select: { languageCode: true, level: true, minutesPerDay: true, createdAt: true, preference: { select: { layers: true } } } },
        answers: { select: { languageCode: true, videoSlug: true, answer: true } },
        watchSessions: { select: { languageCode: true, videoSlug: true, day: true, seconds: true } },
        manualTimes: { select: { languageCode: true, day: true, minutes: true } },
        videoProgress: { select: { languageCode: true, videoSlug: true, positionSeconds: true, watched: true } },
        subscription: { select: { status: true, plan: true, currentPeriodEnd: true, cancelAtPeriodEnd: true } },
        host: { select: { name: true, nameArabic: true, story: true, topics: true, videos: { where: { deletedAt: null }, select: { title: true, status: true, createdAt: true } } } },
      },
    });
    if (!user) return null;
    const waitlist = await db().waitlistEntry.findMany({ where: { email: user.email.toLowerCase() }, select: { languageCode: true, createdAt: true } });
    return {
      exportedAt: new Date().toISOString(),
      about: "Your Instik data. Payments are held by Stripe and are not part of this file.",
      account: { name: user.name, email: user.email, createdAt: user.createdAt, role: user.role === "CREATOR" ? "creator" : "learner", timeZone: user.timeZone, reminders: user.remindersOn, hourSound: user.hourSound, rhythmRange: user.rhythmRange },
      languages: user.languages.map((l) => ({ languageCode: l.languageCode, level: l.level, minutesPerDay: l.minutesPerDay, since: l.createdAt, transcriptLayers: l.preference?.layers ?? null })),
      watching: user.watchSessions,
      addedTime: user.manualTimes,
      progress: user.videoProgress,
      answers: user.answers,
      waitlist,
      subscription: user.subscription,
      creator: user.host ? { host: { name: user.host.name, nameArabic: user.host.nameArabic, story: user.host.story, topics: user.host.topics }, videos: user.host.videos } : null,
    };
  },

  async deleteLearner({ userId, email, kind, role }) {
    await db().$transaction(async (tx) => {
      // The grant history is append-only; the deletion is the one allowed delete, and only inside this transaction.
      await tx.$executeRaw`SELECT set_config('app.allow_grant_event_delete', 'on', true)`;
      await tx.accessGrantEvent.deleteMany({ where: { userId } });
      await tx.user.update({ where: { id: userId }, data: { stripeCustomerId: null } }); // never delete the Stripe customer
      await tx.waitlistEntry.deleteMany({ where: { email: email.toLowerCase() } });
      await tx.verificationToken.deleteMany({ where: { identifier: email } });
      await tx.signInAttempt.deleteMany({ where: { key: `email:${email.toLowerCase()}` } });
      // Everything else of theirs (accounts, sessions, languages, answers, watching, added time, progress, subscription) goes with the row.
      // Counted views, payouts and earnings keep their rows: their link to this account is cleared (ON DELETE SET NULL).
      await tx.user.delete({ where: { id: userId } });
      await tx.deletionRecord.create({ data: { kind, role } });
    });
  },

  async tombstoneCreator({ userId, email, kind, role }) {
    await db().$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.allow_grant_event_delete', 'on', true)`;
      await tx.accessGrantEvent.deleteMany({ where: { userId } });
      // Their name in the two append-only histories becomes "Former host": the one edit those triggers allow, only inside this transaction.
      await tx.$executeRaw`SELECT set_config('app.allow_actor_anonymise', 'on', true)`;
      await tx.videoStatusEvent.updateMany({ where: { actorId: userId }, data: { actorLabel: "Former host" } });
      await tx.thumbnailEvent.updateMany({ where: { actorId: userId }, data: { actorLabel: "Former host" } });
      const host = await tx.host.findUnique({ where: { userId }, select: { id: true } });
      if (host) {
        await tx.videoThumbnail.deleteMany({ where: { video: { hostId: host.id } } });
        await tx.video.updateMany({ where: { hostId: host.id, deletedAt: null }, data: { status: "REMOVED" } });
        await tx.host.update({ where: { id: host.id }, data: { name: "Former host", nameArabic: null, story: "", topics: [], photo: null } });
      }
      await tx.account.deleteMany({ where: { userId } });
      await tx.session.deleteMany({ where: { userId } });
      await tx.learnerLanguage.deleteMany({ where: { userId } });
      await tx.comprehensionAnswer.deleteMany({ where: { userId } });
      await tx.watchSession.deleteMany({ where: { userId } });
      await tx.manualTime.deleteMany({ where: { userId } });
      await tx.videoProgress.deleteMany({ where: { userId } });
      await tx.subscription.deleteMany({ where: { userId } });
      await tx.waitlistEntry.deleteMany({ where: { email: email.toLowerCase() } });
      await tx.verificationToken.deleteMany({ where: { identifier: email } });
      await tx.signInAttempt.deleteMany({ where: { key: `email:${email.toLowerCase()}` } });
      await tx.decisionEmail.updateMany({ where: { toEmail: email }, data: { toEmail: "deleted" } });
      await tx.creatorInvite.updateMany({ where: { usedById: userId }, data: { email: placeholderEmail(userId), name: "Deleted" } });
      // The account row stays as a tombstone so earnings, payouts and counted views keep their link; it has no email, name or way in.
      await tx.user.update({
        where: { id: userId },
        data: { email: placeholderEmail(userId), name: null, image: null, emailVerified: null, timeZone: null, stripeCustomerId: null, manualAccessAt: null, deletedAt: new Date() },
      });
      await tx.deletionRecord.create({ data: { kind, role } });
    });
  },
};
