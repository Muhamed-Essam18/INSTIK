import type { CentsProblem } from "./rules";

// What the earnings screens say. Short, calm and specific: what happened and what to do next. No blame, no alarm words.

export type RevenueField = "grossCents" | "vatCents" | "feesCents" | "refundsCents";

export const fieldLabel: Record<RevenueField, string> = {
  grossCents: "Subscription revenue (gross)",
  vatCents: "VAT collected",
  feesCents: "Payment fees",
  refundsCents: "Refunds",
};

export type SaveReason = "month" | "future" | "closed" | "stale" | "negative" | "not-whole" | "too-large" | "read-only";

/** The sentence shown when a revenue save is not accepted. */
export function saveRefusal(reason: SaveReason, field?: RevenueField): string {
  switch (reason) {
    case "month":
      return "Choose a month from the list.";
    case "future":
      return "That month hasn't started yet.";
    case "closed":
      return "This month is closed, so its numbers stay as they are. Corrections go in as an adjustment in the open month.";
    case "stale":
      return "Figures changed. Reload to see them.";
    case "negative":
      return `${field ? fieldLabel[field] : "That amount"} can't be below zero.`;
    case "not-whole":
      return "Use euros with up to two decimals, like 12.50.";
    case "too-large":
      return "That amount is larger than we can keep. Please check it.";
    case "read-only":
      return "These figures come from the payment provider and can't be edited here.";
  }
}

/** The sentence for a typed amount that could not be read. */
export function amountProblem(reason: CentsProblem, label: string): string {
  switch (reason) {
    case "empty":
      return `Please fill in ${label.toLowerCase()}. Zero is fine.`;
    case "negative":
      return `${label} can't be below zero.`;
    case "too-large":
      return "That amount is larger than we can keep. Please check it.";
    case "too-many-decimals":
    case "not-a-number":
      return `${label}: use euros with up to two decimals, like 12.50.`;
  }
}

export const NOT_ENTERED = "Revenue for this month hasn't been entered yet.";
export const NO_VIEWS = "No counted views this month, so nobody earns anything.";
export const ESTIMATED = "estimated";
export const FINAL = "final";

/** Shown when net revenue is floored at zero (the amount is passed in already formatted). */
export const netZeroExplanation = (zero: string) =>
  `Net revenue is ${zero} this month because VAT, fees and refunds are as much as the gross revenue. Nobody earns this month.`;

export const LEFTOVER_CENTS_HELP =
  "When a split does not divide into whole cents, the extra cents go to the creators with the largest remainders, earlier-joined first.";

export type AdjustmentRefusal = "month" | "future" | "closed" | "not-whole" | "zero" | "too-large" | "no-note" | "note-too-long";

/** The sentence shown when an adjustment is not accepted. */
export function adjustmentRefusal(reason: AdjustmentRefusal): string {
  switch (reason) {
    case "month":
      return "Choose a month from the list.";
    case "future":
      return "That month hasn't started yet.";
    case "closed":
      return "That month is closed. Add the adjustment to the open month instead.";
    case "not-whole":
      return "Use euros with up to two decimals, like -12.50.";
    case "zero":
      return "An adjustment needs an amount, plus or minus. Zero changes nothing.";
    case "too-large":
      return "That amount is larger than we can keep. Please check it.";
    case "no-note":
      return "Add a short note: which month it corrects and why.";
    case "note-too-long":
      return "Please shorten the note to 200 characters or fewer.";
  }
}

export type CloseRefusal = "month" | "not-ended" | "no-revenue" | "skipped-lines" | "wrong-mode";

export function closeRefusal(reason: CloseRefusal): string {
  switch (reason) {
    case "month":
      return "Choose a month from the list.";
    case "not-ended":
      return "This month hasn't ended yet. You can close it once it has.";
    case "no-revenue":
      return "Enter this month's revenue first, then close it.";
    case "skipped-lines":
      return "Some Stripe payments for this month weren't counted (for example another currency). Sort that out, or switch the month to figures entered by hand, then close it.";
    case "wrong-mode":
      return "These figures were fetched in the other Stripe mode (test or live). Refresh them, or switch the month to figures entered by hand, then close it.";
  }
}

export const CLOSE_CONFIRM = (monthLabel: string) => `Close ${monthLabel}? This locks its numbers. Corrections go in as adjustments in the next open month.`;

export type PayoutRefusal = "month" | "open" | "nothing-to-pay" | "already-paid" | "empty" | "too-long" | "not-found" | "not-paid" | "already-reversed";

export function payoutRefusal(reason: PayoutRefusal): string {
  switch (reason) {
    case "month":
    case "not-found":
      return "We couldn't find that payment. Reload and try again.";
    case "open":
      return "Close the month first, then mark payments.";
    case "nothing-to-pay":
      return "There is nothing to pay this creator for this month.";
    case "already-paid":
      return "This creator is already marked as paid.";
    case "empty":
      return "Add a reference, like the bank transfer number.";
    case "too-long":
      return "Please shorten the reference to 120 characters or fewer.";
    case "not-paid":
      return "Only a payment can be undone.";
    case "already-reversed":
      return "This payment has already been undone.";
  }
}

// ---- Spec 16: Stripe revenue ----

export type RefreshRefusal = "month" | "future" | "closed" | "unavailable" | "manual" | "unreachable" | "rate-limited" | "auth" | "unexpected-shape" | "wrong-mode" | "too-large";

/** The sentence shown when a refresh from Stripe did not go through. Says what happened and what to do next; nothing from Stripe's own text. */
export function refreshRefusal(reason: RefreshRefusal): string {
  switch (reason) {
    case "month":
      return "Choose a month from the list.";
    case "future":
      return "That month hasn't started yet.";
    case "closed":
      return "This month is closed, so its numbers stay as they are.";
    case "unavailable":
      return "Stripe isn't set up on this site yet. You can enter the figures by hand.";
    case "manual":
      return "This month uses figures entered by hand. Switch to Stripe first if you want them from Stripe.";
    case "unreachable":
      return "We couldn't reach Stripe. The figures shown are from the last time it worked. Try again in a minute, or enter them by hand.";
    case "rate-limited":
      return "Stripe asked us to slow down. Please try again in a minute.";
    case "auth":
      return "Stripe didn't accept our access key, so nothing was changed. Please check the key in the site settings.";
    case "unexpected-shape":
      return "Stripe sent something we couldn't read, so nothing was changed. Please try again, and tell the developers if it keeps happening.";
    case "wrong-mode":
      return "Stripe sent figures from the other mode (test or live), so nothing was changed. Please check the key in the site settings.";
    case "too-large":
      return "This month has more payments than one refresh can read, so nothing was changed. You can enter the figures by hand for now.";
  }
}

/** Shown when a refresh was asked for too soon after the last one. */
export const refreshCooldown = (secondsLeft: number) => `Refreshed a moment ago. Please try again in ${secondsLeft} second${secondsLeft === 1 ? "" : "s"}.`;

export const REFRESHED = "Updated from Stripe.";
export const REFRESHED_NO_CHANGE = "Already up to date with Stripe.";

export const SOURCE_STRIPE = "From Stripe";
export const SOURCE_HAND = "Entered by hand";
export const MODE_TEST_NOTICE = "Test mode, not real money.";
export const MODE_LIVE = "Live";
export const NOT_FETCHED = "These figures haven't been fetched from Stripe yet.";
export const NO_PAYMENTS = "Stripe has no payments for this month.";

/** Why a month with Stripe figures can't be closed yet (skipped payments, or figures fetched in the other mode). */
export const CLOSE_BLOCKED_STRIPE =
  "These Stripe figures can't be closed yet: some payments weren't counted (for example another currency), or they were fetched in the other mode. Refresh them, or enter the figures by hand.";

export type SwitchRefusal = "month" | "future" | "closed" | "same-source" | "no-figures" | "unavailable";

/** The sentence shown when a source switch is not accepted. */
export function switchRefusal(reason: SwitchRefusal): string {
  switch (reason) {
    case "month":
      return "Choose a month from the list.";
    case "future":
      return "That month hasn't started yet.";
    case "closed":
      return "This month is closed, so its numbers stay as they are.";
    case "same-source":
      return "This month already uses that source.";
    case "no-figures":
      return "There is nothing to switch yet. Just fetch the figures from Stripe or enter them by hand.";
    case "unavailable":
      return "Stripe isn't set up on this site yet.";
  }
}

/** The calm confirmation before a month changes source. It says what will no longer be used, and that a record is kept. */
export const SWITCH_CONFIRM = (monthLabel: string, to: "MANUAL" | "GATEWAY") =>
  to === "MANUAL"
    ? `Switch ${monthLabel} to figures entered by hand? The Stripe figures for this month will no longer be used. A record of what was set aside is kept.`
    : `Switch ${monthLabel} to Stripe? The figures entered by hand for this month will no longer be used. A record of what was set aside is kept.`;

export const NO_STRIPE_SUBSCRIPTIONS_YET =
  "Our records show no Stripe subscription before this month ended, so Stripe probably has nothing for it. Entering the figures by hand is the likely fit.";

export const OTHER_MODE_FIGURES =
  "The figures stored for this month were fetched in the other mode (test or live), so they aren't shown. Refresh to fetch them again, or enter them by hand instead.";
