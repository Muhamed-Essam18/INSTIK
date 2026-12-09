// Where a month's revenue figures come from (spec 11, contracts/revenue-source.md). Everything after this interface (net revenue, the
// 80/20 pool, shares, rounding, closing, payouts) reads only these figures and never knows how they were obtained. For now an owner
// types them in; a payment gateway can later fill the same record without changing the earnings logic.
// Pure of any database or network code: the manual source is given a function that reads the stored row.

export type RevenueSourceKind = "MANUAL" | "GATEWAY";

/** Which Stripe mode figures came from (spec 16). Hand-entered figures have none. */
export type RevenueMode = "LIVE" | "TEST";

export type MonthRevenue = {
  /** "YYYY-MM" in Europe/Warsaw. */
  month: string;
  currency: string;
  grossCents: number;
  vatCents: number;
  feesCents: number;
  refundsCents: number;
  source: RevenueSourceKind;
  /** For optimistic saves of the manual source; a read-only source may use 0. */
  version: number;
  /** Gateway figures only: the Stripe mode they were fetched in. */
  mode?: RevenueMode | null;
  /** Gateway figures only: when they were last fetched. */
  fetchedAt?: Date | null;
  /** Gateway figures only: lines that block closing (another currency), and lines left out for a harmless reason. */
  skippedCount?: number;
  leftOutCount?: number;
};

export interface RevenueSource {
  /** The month's figures, or null when none have been entered yet. Never throws for "not entered". */
  getMonthRevenue(month: string): Promise<MonthRevenue | null>;
}

/** The manual source: reads the figures an owner entered (stored in `MonthlyRevenue`). */
export function createManualRevenueSource(read: (month: string) => Promise<MonthRevenue | null>): RevenueSource {
  return { getMonthRevenue: (month) => read(month) };
}

/**
 * The Stripe source (spec 16): reads the figures stored by the last owner refresh. It makes no network call and never imports Stripe code.
 * Figures from the other mode are never returned: a site running live does not see test figures, and the reverse.
 */
export function createStripeRevenueSource(deps: { read: (month: string) => Promise<MonthRevenue | null>; mode: RevenueMode }): RevenueSource {
  return {
    async getMonthRevenue(month) {
      const row = await deps.read(month);
      return row && row.source === "GATEWAY" && row.mode === deps.mode ? row : null;
    },
  };
}
