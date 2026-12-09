// Which Stripe mode this site runs in (spec 016, research R7). The secret key decides it: a live key is only accepted by env() when
// BILLING_LIVE=true, so reading the key is reading the site's mode. Pure: no environment access here.

export type StripeMode = "LIVE" | "TEST";

/** `sk_live_` / `rk_live_` keys are live; every other key (including a missing one) is treated as test. */
export function stripeModeFromKey(key: string | undefined): StripeMode {
  return /^[sr]k_live_/.test(key ?? "") ? "LIVE" : "TEST";
}
