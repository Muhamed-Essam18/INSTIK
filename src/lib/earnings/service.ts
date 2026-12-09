import { hasRole, type Actor } from "@/lib/roles/actor";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { hasMonthEnded, isMonthKey, monthKeyOf, monthRange, previousMonth } from "@/lib/time/warsaw";
import { CURRENCY, isPaid, REFRESH_COOLDOWN_SECONDS, validateAdjustment, validateReference, validateRevenue, type PayoutRecord, type RevenueFigures } from "./rules";
import type { MonthRevenue, RevenueMode, RevenueSource } from "./revenue-source";
import type { AdjustmentRefusal, CloseRefusal, PayoutRefusal, SaveReason, RevenueField } from "./messages";
import { computeStatement } from "./split";
import type { DashboardData } from "./dashboard-data";
import { bucketMonth, type MonthFigures, type RevenueLineInput } from "./stripe-month";
import { StripeFetchError, type StripeFetchErrorKind } from "./stripe-schemas";

// The owner's earnings (spec 11): the monthly statement, revenue entry, and the creator numbers. The database (`EarningsStore`) and the
// revenue source are passed in, so the rules are tested without them. Every owner function checks the owner role first and throws
// `ForbiddenError` before touching the store; creator functions are scoped to the acting creator's own id.

export type AdjustmentRecord = {
  id: string;
  month: string;
  amountCents: number;
  currency: string;
  note: string;
  byId: string | null;
  at: Date;
  /** Spec 16: set only for a late Stripe refund: the closed month it belongs to, its Stripe reference and mode. */
  relatesToMonth?: string | null;
  stripeRef?: string | null;
  mode?: RevenueMode | null;
};

/** One Stripe item behind a Stripe-sourced month (spec 16). Stored with the month and mode; never holds customer details. */
export type RevenueLineRow = RevenueLineInput & { month: string; mode: RevenueMode };

/** What a Stripe refresh stores for a month in one go. */
export type GatewaySnapshot = {
  month: string;
  mode: RevenueMode;
  currency: string;
  figures: MonthFigures;
  lines: RevenueLineInput[];
  skippedCount: number;
  leftOutCount: number;
  fetchedAt: Date;
  updatedById: string;
};

export type LateAdjustmentRow = { month: string; amountCents: number; currency: string; note: string; byId: string | null; at: Date; relatesToMonth: string; stripeRef: string; mode: RevenueMode };

/** A source switch as recorded: who, when, from which source to which, and the figures that were set aside (all null when there were none). */
export type SourceSwitchRow = {
  month: string;
  fromSource: "MANUAL" | "GATEWAY";
  toSource: "MANUAL" | "GATEWAY";
  byId: string | null;
  at: Date;
  discardedCurrency: string | null;
  discardedGrossCents: number | null;
  discardedVatCents: number | null;
  discardedFeesCents: number | null;
  discardedRefundsCents: number | null;
  discardedMode: RevenueMode | null;
  discardedFetchedAt: Date | null;
};

export type RefreshClaim = { claimed: true } | { claimed: false; reason: "cooldown"; secondsLeft: number } | { claimed: false; reason: "closed" };

/** One creator's counted views in a month (only creators with at least one). `joinedAt` decides ties when leftover cents are shared out. */
export type CreatorViewCount = { id: string; name: string; joinedAt: Date; views: number };

export type ClosedMonth = {
  month: string;
  closedAt: Date;
  closedById: string | null;
  currency: string;
  grossCents: number;
  vatCents: number;
  feesCents: number;
  refundsCents: number;
  adjustmentsCents: number;
  netCents: number;
  poolCents: number;
  instikCents: number;
  totalViews: number;
  /** Spec 16: where the frozen figures came from. Absent (null) on months closed before Stripe revenue existed: shown as entered by hand. */
  source?: "MANUAL" | "GATEWAY" | null;
  mode?: RevenueMode | null;
  fetchedAt?: Date | null;
};

export type EarningRecord = { creatorId: string | null; creatorName: string; views: number; earningsCents: number; currency: string };

export type PayoutRow = {
  id: string;
  month: string;
  creatorId: string | null;
  kind: "PAID" | "REVERSAL";
  amountCents: number;
  currency: string;
  reference: string;
  byId: string | null;
  /** The owner's name when the payout is read for display (history); not stored, and not needed to write one. */
  byName?: string | null;
  at: Date;
  reversesId: string | null;
};

export type RevenueSave = RevenueFigures & { month: string; currency: string; version: number; updatedById: string };

export interface EarningsTx {
  /** Locks the month's row (creating it open when it is missing) and returns it when the month is closed. */
  lockMonth(month: string): Promise<ClosedMonth | null>;
  getRevenue(month: string): Promise<MonthRevenue | null>;
  /** Writes the month's revenue (insert or update) and appends the matching `RevenueChange`, in this transaction. */
  saveRevenue(row: RevenueSave): Promise<void>;
  adjustments(month: string): Promise<AdjustmentRecord[]>;
  insertAdjustment(row: Omit<AdjustmentRecord, "id" | "at"> & { at: Date }): Promise<void>;
  /** Spec 16: replaces the month's revenue row (source GATEWAY) and its set of lines, and appends a RevenueChange. Lines already stored for another month are left alone. */
  replaceGatewaySnapshot(snapshot: GatewaySnapshot): Promise<void>;
  /** Spec 16: adds a late-refund adjustment; does nothing when that (mode, stripeRef) already has one. */
  insertLateAdjustment(row: LateAdjustmentRow): Promise<void>;
  /** Spec 16: removes the month's revenue row and its Stripe lines (a source switch). History (changes, switches) is kept. */
  deleteRevenue(month: string): Promise<void>;
  /** Spec 16: appends the record of a source switch, with the figures that were set aside. */
  appendSourceSwitch(row: SourceSwitchRow): Promise<void>;
  creatorViews(month: string): Promise<CreatorViewCount[]>;
  /** Stores the frozen month and one earning per creator, and marks the month closed. */
  closeMonth(month: ClosedMonth, earnings: EarningRecord[]): Promise<void>;
  /** Locks and returns one creator's frozen earning for a closed month. */
  lockEarning(month: string, creatorId: string): Promise<EarningRecord | null>;
  payoutsFor(month: string, creatorId: string): Promise<PayoutRow[]>;
  getPayout(id: string): Promise<PayoutRow | null>;
  insertPayout(row: Omit<PayoutRow, "id">): Promise<void>;
}

export interface EarningsStore {
  transaction<T>(work: (tx: EarningsTx) => Promise<T>): Promise<T>;
  /** Months that have revenue, counted views or a closing, with whether each is closed. */
  knownMonths(): Promise<{ month: string; closed: boolean }[]>;
  getRevenue(month: string): Promise<MonthRevenue | null>;
  getClosed(month: string): Promise<ClosedMonth | null>;
  creatorViews(month: string): Promise<CreatorViewCount[]>;
  adjustments(month: string): Promise<AdjustmentRecord[]>;
  earnings(month: string): Promise<EarningRecord[]>;
  payouts(month: string): Promise<PayoutRow[]>;
  /** Spec 16: claims a refresh of an open month: succeeds only when the last claim is at least `cooldownSeconds` old (one atomic update). */
  claimRefresh(month: string, cooldownSeconds: number, now: Date): Promise<RefreshClaim>;
  /** Spec 16: the Stripe references that already became an adjustment in this mode (any month). */
  adjustedRefs(mode: RevenueMode): Promise<Set<string>>;
  /** Spec 16: when Stripe created the earliest subscription we know of (a hint for "Stripe probably has nothing for this month"), or null when none. */
  firstStripeSubscriptionAt(): Promise<Date | null>;
  /** Spec 16: one page of a month's Stripe lines, oldest first, with the month's totals by status. Frozen months keep their lines too. */
  listLines(month: string, page: number, pageSize: number): Promise<{ rows: RevenueLineRow[]; total: number; skipped: number; leftOut: number }>;
}

/** One page of the payments a Stripe month is made of (spec 16). No customer details: a reference, a date and amounts. */
export type RevenueLinesView = { lines: RevenueLineRow[]; total: number; page: number; pageCount: number; skipped: number; leftOut: number };

export const LINES_PAGE_SIZE = 50;

/** What the service needs from Stripe: one parsed month (the real fetcher lives in stripe-fetch.ts; nothing here imports Stripe). */
export interface RefreshGateway {
  fetchMonth(input: { month: string; mode: RevenueMode; lateScanFrom: string | null }): Promise<import("./stripe-schemas").ParsedStripeMonth>;
}

/** Reads one creator's dashboard (cached in the real app). The service passes it only the acting creator's own id, never one from input. */
export type ReadDashboard = (creatorId: string, month: string, minute: string) => Promise<DashboardData>;

export type Deps = {
  store: EarningsStore;
  revenue: RevenueSource;
  /** A dependency, not a public helper: only `instance.ts` wires the real cached reader (tests pass a plain function). */
  readDashboard?: ReadDashboard;
  now?: () => Date;
  /** Spec 16: the Stripe reader and the mode the site runs in. Both absent means Stripe is not set up: hand entry only. */
  gateway?: RefreshGateway;
  mode?: RevenueMode;
};

export type StatementLineView = {
  creatorId: string | null;
  name: string;
  views: number;
  shareBasisPoints: number;
  /** Null while the month is open and no revenue has been entered. */
  earningsCents: number | null;
  /** Null while the month is open. */
  payout: "paid" | "unpaid" | null;
  paidAt: Date | null;
};

export type StatementView = {
  month: string;
  final: boolean;
  closedAt: Date | null;
  closedById: string | null;
  currency: string;
  revenue: MonthRevenue | null;
  adjustments: AdjustmentRecord[];
  adjustmentsCents: number;
  netCents: number | null;
  netFloored: boolean;
  poolCents: number | null;
  instikCents: number | null;
  totalViews: number;
  lines: StatementLineView[];
  /** The latest 100 payout records, newest first. */
  payouts: PayoutRow[];
  payoutsTruncated: boolean;
  /** The month has ended in Warsaw time. */
  ended: boolean;
  /** Open, ended and revenue entered (and, for Stripe figures, nothing skipped and fetched in the site's own mode). */
  canClose: boolean;
  /** Spec 16: Stripe is set up on this site (a key is present). */
  stripeConfigured: boolean;
  /** Spec 16: the Stripe mode this site runs in, or null when Stripe is not set up. */
  siteMode: RevenueMode | null;
  /** Spec 16: an owner may refresh this month from Stripe now (open, Stripe set up, not hand-entered). */
  canRefresh: boolean;
  /** Spec 16: our records show no Stripe subscription before this month ended, so Stripe probably has nothing for it (hand entry is the likely fit). */
  noStripeSubscriptionsYet: boolean;
  /** Spec 16: the source an owner may move this month to (it has figures, Stripe is set up), or null when there is nothing to switch. */
  switchTo: "MANUAL" | "GATEWAY" | null;
  /** Spec 16: Stripe figures are stored for this month but were fetched in the other mode, so they are not shown until a refresh. */
  otherModeFigures: boolean;
};

export type MonthEntry = { month: string; status: "open" | "closed" };

export type SaveRevenueInput = { month: string; figures: RevenueFigures; expectedVersion: number };
export type SaveRevenueResult = { ok: true; version: number } | { ok: false; reason: SaveReason; field?: RevenueField };

export type RefreshReason = "month" | "future" | "closed" | "unavailable" | "manual" | StripeFetchErrorKind;
export type RefreshResult = { ok: true; fetchedAt: Date; changed: boolean } | { ok: false; reason: RefreshReason } | { ok: false; reason: "cooldown"; secondsLeft: number };

export type SwitchSourceInput = { month: string; to: "MANUAL" | "GATEWAY" };
export type SwitchSourceResult = { ok: true } | { ok: false; reason: "month" | "future" | "closed" | "same-source" | "no-figures" | "unavailable" };

export type AddAdjustmentInput = { month: string; amountCents: number; note: string };
export type AddAdjustmentResult = { ok: true } | { ok: false; reason: AdjustmentRefusal };

export type CloseResult =
  | { ok: true; alreadyClosed: boolean; /** The creators who had counted views (so their dashboards can be refreshed). */ creatorIds: string[] }
  | { ok: false; reason: CloseRefusal };

export type MarkPaidInput = { month: string; creatorId: string; reference: string };
export type PayoutResult = { ok: true } | { ok: false; reason: PayoutRefusal };

/** Hand-entered figures can always be closed. Stripe figures only when nothing is skipped and they were fetched in the mode the site runs in. */
function canCloseFigures(revenue: MonthRevenue, mode: RevenueMode | undefined): boolean {
  if (revenue.source !== "GATEWAY") return true;
  return (revenue.skippedCount ?? 0) === 0 && revenue.mode === (mode ?? null);
}

const PAYOUT_HISTORY = 100;
const MONTH_LIST = 24;

export const owner = (actor: Actor | null | undefined): Actor => {
  if (!actor || actor.role !== "owner") throw new ForbiddenError();
  return actor;
};

export function createEarningsService(deps: Deps) {
  const now = () => (deps.now ? deps.now() : new Date());

  async function getStatement(actor: Actor | null | undefined, month: string): Promise<StatementView | null> {
    owner(actor);
    if (!isMonthKey(month)) return null;
    const at = now();
    const ended = hasMonthEnded(month, at);
    const closed = await deps.store.getClosed(month);
    const [adjustments, allPayouts] = await Promise.all([deps.store.adjustments(month), deps.store.payouts(month)]);
    const history = [...allPayouts].sort((a, b) => b.at.getTime() - a.at.getTime());
    const base = {
      month,
      adjustments,
      payouts: history.slice(0, PAYOUT_HISTORY),
      payoutsTruncated: history.length > PAYOUT_HISTORY,
      ended,
      stripeConfigured: Boolean(deps.gateway && deps.mode),
      siteMode: deps.gateway && deps.mode ? deps.mode : null,
    };

    if (closed) {
      const earnings = await deps.store.earnings(month);
      const lines = earnings
        .map((e): StatementLineView => {
          const records = allPayouts.filter((p) => p.creatorId === e.creatorId);
          const paid = isPaid(e.earningsCents, records as PayoutRecord[]);
          const latest = records.filter((p) => p.kind === "PAID").sort((a, b) => b.at.getTime() - a.at.getTime())[0];
          return {
            creatorId: e.creatorId,
            name: e.creatorName,
            views: e.views,
            shareBasisPoints: closed.totalViews > 0 ? Math.round((e.views * 10_000) / closed.totalViews) : 0,
            earningsCents: e.earningsCents,
            payout: paid ? "paid" : "unpaid",
            paidAt: paid && latest ? latest.at : null,
          };
        })
        .sort((a, b) => b.views - a.views || String(a.creatorId).localeCompare(String(b.creatorId)));
      return {
        ...base,
        final: true,
        closedAt: closed.closedAt,
        closedById: closed.closedById,
        currency: closed.currency,
        revenue: {
          month,
          currency: closed.currency,
          grossCents: closed.grossCents,
          vatCents: closed.vatCents,
          feesCents: closed.feesCents,
          refundsCents: closed.refundsCents,
          // A month closed before Stripe revenue existed has no frozen source: it was entered by hand.
          source: closed.source ?? "MANUAL",
          version: 0,
          mode: closed.mode ?? null,
          fetchedAt: closed.fetchedAt ?? null,
        },
        adjustmentsCents: closed.adjustmentsCents,
        netCents: closed.netCents,
        netFloored: closed.grossCents > 0 && closed.netCents === 0,
        poolCents: closed.poolCents,
        instikCents: closed.instikCents,
        totalViews: closed.totalViews,
        lines,
        canClose: false,
        canRefresh: false,
        noStripeSubscriptionsYet: false,
        switchTo: null,
        otherModeFigures: false,
      };
    }

    const [revenue, creators] = await Promise.all([deps.revenue.getMonthRevenue(month), deps.store.creatorViews(month)]);
    const firstSubscription = deps.gateway && deps.mode ? await deps.store.firstStripeSubscriptionAt() : null;
    const stored = await deps.store.getRevenue(month);
    const noStripeSubscriptionsYet = Boolean(deps.gateway && deps.mode) && (firstSubscription === null || firstSubscription.getTime() >= monthRange(month).end.getTime());
    const adjustmentsCents = adjustments.reduce((sum, a) => sum + a.amountCents, 0);
    const statement = computeStatement({ revenue: revenue ?? { grossCents: 0, vatCents: 0, feesCents: 0, refundsCents: 0 }, adjustmentsCents, creators });
    const lines = statement.lines.map((l): StatementLineView => ({
      creatorId: l.id,
      name: l.name,
      views: l.views,
      shareBasisPoints: l.shareBasisPoints,
      earningsCents: revenue ? l.earningsCents : null,
      payout: null,
      paidAt: null,
    }));
    return {
      ...base,
      final: false,
      closedAt: null,
      closedById: null,
      currency: revenue?.currency ?? CURRENCY,
      revenue,
      adjustmentsCents,
      netCents: revenue ? statement.netCents : null,
      netFloored: revenue ? revenue.grossCents > 0 && statement.rawNetCents <= 0 : false,
      poolCents: revenue ? statement.poolCents : null,
      instikCents: revenue ? statement.instikCents : null,
      totalViews: statement.totalViews,
      lines,
      canClose: ended && revenue !== null && canCloseFigures(revenue, deps.mode),
      // Stripe figures can be refreshed unless the month is hand-entered. A month with no figures yet can start from Stripe.
      canRefresh: Boolean(deps.gateway && deps.mode) && (revenue === null || revenue.source === "GATEWAY"),
      noStripeSubscriptionsYet,
      // A row exists (hand-entered, or Stripe in either mode) and Stripe is set up, so there is another source to move to.
      switchTo: stored && deps.gateway && deps.mode ? (stored.source === "GATEWAY" ? "MANUAL" : "GATEWAY") : null,
      otherModeFigures: stored !== null && stored.source === "GATEWAY" && revenue === null,
    };
  }

  /** The months an owner can pick: the current month, then every month with revenue, views or a closing, newest first, at most 24. */
  async function listMonths(actor: Actor | null | undefined): Promise<MonthEntry[]> {
    owner(actor);
    const known = await deps.store.knownMonths();
    const byMonth = new Map<string, boolean>([[monthKeyOf(now()), false]]);
    for (const k of known) byMonth.set(k.month, (byMonth.get(k.month) ?? false) || k.closed);
    return [...byMonth]
      .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
      .slice(0, MONTH_LIST)
      .map(([month, closed]) => ({ month, status: closed ? "closed" : "open" }));
  }

  async function saveRevenue(actor: Actor | null | undefined, input: SaveRevenueInput): Promise<SaveRevenueResult> {
    const who = owner(actor);
    if (!isMonthKey(input.month)) return { ok: false, reason: "month" };
    if (input.month > monthKeyOf(now())) return { ok: false, reason: "future" };
    const check = validateRevenue(input.figures);
    if (!check.ok) return { ok: false, reason: check.reason, field: check.field };

    return deps.store.transaction(async (tx): Promise<SaveRevenueResult> => {
      const closed = await tx.lockMonth(input.month);
      if (closed) return { ok: false, reason: "closed" };
      const existing = await tx.getRevenue(input.month);
      if (existing && existing.source !== "MANUAL") return { ok: false, reason: "read-only" };
      const current = existing?.version ?? 0;
      if (input.expectedVersion !== current) return { ok: false, reason: "stale" };
      const version = current + 1;
      await tx.saveRevenue({ ...input.figures, month: input.month, currency: existing?.currency ?? CURRENCY, version, updatedById: who.id });
      return { ok: true, version };
    });
  }

  /**
   * Fills an open month's figures from Stripe (spec 16). Owner only. Order matters: cheap refusals first, then the cooldown claim (so two
   * owners cannot both fetch), then the Stripe reads (outside any database transaction), then one transaction that re-checks the month is
   * still open and Stripe-sourced and replaces the stored figures, lines and late-refund adjustments together. If Stripe fails, nothing changes.
   */
  async function refreshRevenue(actor: Actor | null | undefined, month: string): Promise<RefreshResult> {
    const who = owner(actor);
    const { gateway, mode } = deps;
    if (!gateway || !mode) return { ok: false, reason: "unavailable" };
    if (!isMonthKey(month)) return { ok: false, reason: "month" };
    if (month > monthKeyOf(now())) return { ok: false, reason: "future" };
    if (await deps.store.getClosed(month)) return { ok: false, reason: "closed" };
    const before = await deps.store.getRevenue(month);
    if (before && before.source !== "GATEWAY") return { ok: false, reason: "manual" };

    const claim = await deps.store.claimRefresh(month, REFRESH_COOLDOWN_SECONDS, now());
    if (!claim.claimed) return claim.reason === "closed" ? { ok: false, reason: "closed" } : { ok: false, reason: "cooldown", secondsLeft: claim.secondsLeft };

    // The run of closed months just before this one: refunds from then on may have arrived after those months closed (research R5).
    const known = await deps.store.knownMonths();
    const closedMonths = new Set(known.filter((k) => k.closed).map((k) => k.month));
    let lateScanFrom: string | null = null;
    for (let m = previousMonth(month); closedMonths.has(m); m = previousMonth(m)) lateScanFrom = m;
    const alreadyAdjusted = await deps.store.adjustedRefs(mode);

    let bucket;
    try {
      bucket = bucketMonth(await gateway.fetchMonth({ month, mode, lateScanFrom }), { month, currency: CURRENCY, closedMonths, alreadyAdjusted });
    } catch (error) {
      // Only the kind leaves this function: never the error's own message.
      return { ok: false, reason: error instanceof StripeFetchError ? error.kind : "unreachable" };
    }

    const fetchedAt = now();
    return deps.store.transaction(async (tx): Promise<RefreshResult> => {
      if (await tx.lockMonth(month)) return { ok: false, reason: "closed" };
      const existing = await tx.getRevenue(month);
      if (existing && existing.source !== "GATEWAY") return { ok: false, reason: "manual" };
      await tx.replaceGatewaySnapshot({
        month,
        mode,
        currency: CURRENCY,
        figures: bucket.figures,
        lines: bucket.lines,
        skippedCount: bucket.skippedCount,
        leftOutCount: bucket.leftOutCount,
        fetchedAt,
        updatedById: who.id,
      });
      for (const late of bucket.lateAdjustments) {
        await tx.insertLateAdjustment({ month, amountCents: late.amountCents, currency: CURRENCY, note: late.note, byId: who.id, at: fetchedAt, relatesToMonth: late.relatesToMonth, stripeRef: late.stripeRef, mode });
      }
      const f = bucket.figures;
      const changed = !before || before.grossCents !== f.grossCents || before.vatCents !== f.vatCents || before.feesCents !== f.feesCents || before.refundsCents !== f.refundsCents || before.mode !== mode;
      return { ok: true, fetchedAt, changed };
    });
  }

  /**
   * Moves an open month from one source to the other (spec 16, FR-013 and FR-014). The month then has no figures until the owner fetches or types
   * them, so the two sources are never mixed. What was set aside is recorded in the switch (who, when, from, to, and the discarded totals).
   * Refused for a closed month, for a month with nothing to switch, and when the month already uses that source.
   */
  async function switchSource(actor: Actor | null | undefined, input: SwitchSourceInput): Promise<SwitchSourceResult> {
    const who = owner(actor);
    if (!isMonthKey(input.month)) return { ok: false, reason: "month" };
    if (input.month > monthKeyOf(now())) return { ok: false, reason: "future" };
    if (input.to === "GATEWAY" && !(deps.gateway && deps.mode)) return { ok: false, reason: "unavailable" };

    return deps.store.transaction(async (tx): Promise<SwitchSourceResult> => {
      if (await tx.lockMonth(input.month)) return { ok: false, reason: "closed" };
      const existing = await tx.getRevenue(input.month);
      if (!existing) return { ok: false, reason: "no-figures" };
      if (existing.source === input.to) return { ok: false, reason: "same-source" };
      await tx.deleteRevenue(input.month);
      await tx.appendSourceSwitch({
        month: input.month,
        fromSource: existing.source,
        toSource: input.to,
        byId: who.id,
        at: now(),
        discardedCurrency: existing.currency,
        discardedGrossCents: existing.grossCents,
        discardedVatCents: existing.vatCents,
        discardedFeesCents: existing.feesCents,
        discardedRefundsCents: existing.refundsCents,
        discardedMode: existing.source === "GATEWAY" ? (existing.mode ?? null) : null,
        discardedFetchedAt: existing.source === "GATEWAY" ? (existing.fetchedAt ?? null) : null,
      });
      return { ok: true };
    });
  }

  /** The payments and refunds a month's Stripe figures are made of, 50 a page with a visible end. Owner only; reads what was stored, never Stripe. */
  async function listRevenueLines(actor: Actor | null | undefined, month: string, page: number): Promise<RevenueLinesView | null> {
    owner(actor);
    if (!isMonthKey(month)) return null;
    const wanted = Number.isInteger(page) && page >= 1 ? page : 1;
    let result = await deps.store.listLines(month, wanted, LINES_PAGE_SIZE);
    const pageCount = Math.max(1, Math.ceil(result.total / LINES_PAGE_SIZE));
    const shown = Math.min(wanted, pageCount);
    if (shown !== wanted) result = await deps.store.listLines(month, shown, LINES_PAGE_SIZE);
    return { lines: result.rows, total: result.total, page: shown, pageCount, skipped: result.skipped, leftOut: result.leftOut };
  }

  /**
   * The acting creator's own dashboard. Takes only the actor: the creator id is `actor.id`, so no input can name another creator.
   * Learners and signed-out visitors are refused; an owner who is also a creator gets their own creator dashboard.
   */
  async function getDashboard(actor: Actor | null | undefined): Promise<DashboardData> {
    if (!actor || !hasRole(actor, "creator")) throw new ForbiddenError();
    if (!deps.readDashboard) throw new Error("The dashboard reader is not set up.");
    const at = now();
    return deps.readDashboard(actor.id, monthKeyOf(at), `${at.toISOString().slice(0, 16)}:00.000Z`);
  }

  /**
   * A signed correction entered in an open month, usually for an earlier closed one (a late refund). It changes that month's net revenue before the
   * 80/20 split. The currency is the month's own, copied here and never taken from input. Append-only: a mistake is cancelled by an opposite entry.
   */
  async function addAdjustment(actor: Actor | null | undefined, input: AddAdjustmentInput): Promise<AddAdjustmentResult> {
    const who = owner(actor);
    if (!isMonthKey(input.month)) return { ok: false, reason: "month" };
    if (input.month > monthKeyOf(now())) return { ok: false, reason: "future" };
    const check = validateAdjustment({ amountCents: input.amountCents, note: input.note });
    if (!check.ok) return { ok: false, reason: check.reason };

    return deps.store.transaction(async (tx): Promise<AddAdjustmentResult> => {
      if (await tx.lockMonth(input.month)) return { ok: false, reason: "closed" };
      const revenue = await tx.getRevenue(input.month);
      await tx.insertAdjustment({ month: input.month, amountCents: input.amountCents, currency: revenue?.currency ?? CURRENCY, note: input.note.trim(), byId: who.id, at: now() });
      return { ok: true };
    });
  }

  /**
   * Closes an ended month: stores its frozen figures and every creator's earnings, and locks them. Idempotent: a second call (a double click, two
   * owners) changes nothing and reports alreadyClosed. Refused before the month has ended in Warsaw time, and with no revenue entered.
   */
  async function closeMonth(actor: Actor | null | undefined, month: string): Promise<CloseResult> {
    const who = owner(actor);
    if (!isMonthKey(month)) return { ok: false, reason: "month" };

    const result = await deps.store.transaction(async (tx): Promise<CloseResult> => {
      if (await tx.lockMonth(month)) return { ok: true, alreadyClosed: true, creatorIds: [] };
      const at = now();
      if (!hasMonthEnded(month, at)) return { ok: false, reason: "not-ended" };
      const revenue = await tx.getRevenue(month);
      if (!revenue) return { ok: false, reason: "no-revenue" };
      // Stripe figures close only when nothing was left unreadable and they were fetched in the mode this site runs in (spec 16, FR-021).
      if (revenue.source === "GATEWAY") {
        if (revenue.mode !== (deps.mode ?? null)) return { ok: false, reason: "wrong-mode" };
        if ((revenue.skippedCount ?? 0) > 0) return { ok: false, reason: "skipped-lines" };
      }

      const adjustmentsCents = (await tx.adjustments(month)).reduce((sum, a) => sum + a.amountCents, 0);
      const statement = computeStatement({ revenue, adjustmentsCents, creators: await tx.creatorViews(month) });
      await tx.closeMonth(
        {
          month,
          closedAt: at,
          closedById: who.id,
          currency: revenue.currency,
          grossCents: revenue.grossCents,
          vatCents: revenue.vatCents,
          feesCents: revenue.feesCents,
          refundsCents: revenue.refundsCents,
          adjustmentsCents,
          netCents: statement.netCents,
          poolCents: statement.poolCents,
          instikCents: statement.instikCents,
          totalViews: statement.totalViews,
          source: revenue.source,
          mode: revenue.source === "GATEWAY" ? (revenue.mode ?? null) : null,
          fetchedAt: revenue.source === "GATEWAY" ? (revenue.fetchedAt ?? null) : null,
        },
        statement.lines.map((l) => ({ creatorId: l.id, creatorName: l.name, views: l.views, earningsCents: l.earningsCents, currency: revenue.currency })),
      );
      return { ok: true, alreadyClosed: false, creatorIds: statement.lines.map((l) => l.id) };
    });

    if (result.ok && result.alreadyClosed) {
      const earned = await deps.store.earnings(month);
      return { ok: true, alreadyClosed: true, creatorIds: earned.flatMap((e) => (e.creatorId ? [e.creatorId] : [])) };
    }
    return result;
  }

  /**
   * Records that a creator has been paid for a closed month. The amount and currency are the frozen earning's own, never from input. Append-only.
   * Refused for an open month, when there is nothing to pay, or when the creator is already marked as paid.
   */
  async function markPaid(actor: Actor | null | undefined, input: MarkPaidInput): Promise<PayoutResult> {
    const who = owner(actor);
    if (!isMonthKey(input.month)) return { ok: false, reason: "month" };
    const reference = validateReference(input.reference);
    if (!reference.ok) return { ok: false, reason: reference.reason };

    return deps.store.transaction(async (tx): Promise<PayoutResult> => {
      if (!(await tx.lockMonth(input.month))) return { ok: false, reason: "open" };
      const earning = await tx.lockEarning(input.month, input.creatorId);
      if (!earning || earning.earningsCents <= 0) return { ok: false, reason: "nothing-to-pay" };
      const records = await tx.payoutsFor(input.month, input.creatorId);
      if (isPaid(earning.earningsCents, records as PayoutRecord[])) return { ok: false, reason: "already-paid" };
      await tx.insertPayout({
        month: input.month,
        creatorId: input.creatorId,
        kind: "PAID",
        amountCents: earning.earningsCents,
        currency: earning.currency,
        reference: reference.value,
        byId: who.id,
        at: now(),
        reversesId: null,
      });
      return { ok: true };
    });
  }

  /** Undoes a payment mistake by adding a reversing record (the payment itself is never edited or deleted); after it, the creator can be marked paid again. */
  async function reversePayout(actor: Actor | null | undefined, input: { payoutId: string; reason: string }): Promise<PayoutResult> {
    const who = owner(actor);
    const reason = validateReference(input.reason);
    if (!reason.ok) return { ok: false, reason: reason.reason };

    return deps.store.transaction(async (tx): Promise<PayoutResult> => {
      const payout = await tx.getPayout(input.payoutId);
      if (!payout || !payout.creatorId) return { ok: false, reason: "not-found" };
      if (payout.kind !== "PAID") return { ok: false, reason: "not-paid" };
      await tx.lockEarning(payout.month, payout.creatorId);
      const records = await tx.payoutsFor(payout.month, payout.creatorId);
      if (records.some((r) => r.kind === "REVERSAL" && r.reversesId === payout.id)) return { ok: false, reason: "already-reversed" };
      await tx.insertPayout({
        month: payout.month,
        creatorId: payout.creatorId,
        kind: "REVERSAL",
        amountCents: payout.amountCents,
        currency: payout.currency,
        reference: reason.value,
        byId: who.id,
        at: now(),
        reversesId: payout.id,
      });
      return { ok: true };
    });
  }

  return { getStatement, listMonths, saveRevenue, refreshRevenue, switchSource, listRevenueLines, addAdjustment, closeMonth, markPaid, reversePayout, getDashboard };
}

export type EarningsService = ReturnType<typeof createEarningsService>;
