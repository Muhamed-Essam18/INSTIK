import "server-only";
import { stripe } from "@/lib/billing/stripe";
import { env } from "@/lib/env";
import { readCreatorDashboard } from "./dashboard";
import { createManualRevenueSource, createStripeRevenueSource, type RevenueSource } from "./revenue-source";
import { createEarningsService } from "./service";
import { createStripeMonthFetcher } from "./stripe-fetch";
import { stripeModeFromKey } from "./stripe-mode";
import { prismaEarningsStore } from "./store";

/**
 * The earnings service wired to the database, the two revenue sources and (when a key is set) Stripe. Built per call so nothing is read at
 * import time. A month's row says which source it uses: a hand-entered row is returned as it is, a Stripe row only when it was fetched in
 * the mode this site runs in (spec 16). With no Stripe key the service has no gateway and the page offers hand entry only.
 */
export const earningsService = () => {
  const key = env().STRIPE_SECRET_KEY;
  const mode = key ? stripeModeFromKey(key) : undefined;
  const read = (month: string) => prismaEarningsStore.getRevenue(month);
  const manual = createManualRevenueSource(read);
  const fromStripe = mode ? createStripeRevenueSource({ read, mode }) : null;

  const revenue: RevenueSource = {
    async getMonthRevenue(month) {
      const row = await manual.getMonthRevenue(month);
      if (!row || row.source === "MANUAL") return row;
      return fromStripe ? fromStripe.getMonthRevenue(month) : null;
    },
  };

  return createEarningsService({
    store: prismaEarningsStore,
    revenue,
    // The cached per-creator dashboard reader: wired here and nowhere else.
    readDashboard: readCreatorDashboard,
    mode,
    gateway: mode ? createStripeMonthFetcher(stripe()) : undefined,
  });
};
