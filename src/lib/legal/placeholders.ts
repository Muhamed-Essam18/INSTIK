// Placeholder text for the four legal pages (spec 017). Clearly a placeholder and not legal advice: the owner pastes lawyer-approved
// wording in the owner editor. Square brackets mark what the lawyer fills in. The refund text matches what billing does today.

export type LegalKind = "PRIVACY" | "TERMS" | "REFUNDS" | "IMPRINT";
export const LEGAL_KINDS: readonly LegalKind[] = ["PRIVACY", "TERMS", "REFUNDS", "IMPRINT"];

export const LEGAL_SLUGS: Record<LegalKind, string> = { PRIVACY: "privacy", TERMS: "terms", REFUNDS: "refunds", IMPRINT: "imprint" };
export const LEGAL_TITLES: Record<LegalKind, string> = {
  PRIVACY: "Privacy policy",
  TERMS: "Terms of service",
  REFUNDS: "Refunds and cancellation",
  IMPRINT: "Imprint and contact",
};
export const LEGAL_NAV_LABELS: Record<LegalKind, string> = { PRIVACY: "Privacy", TERMS: "Terms", REFUNDS: "Refunds and cancellation", IMPRINT: "Imprint and contact" };
export const LEGAL_DESCRIPTIONS: Record<LegalKind, string> = {
  PRIVACY: "What Instik stores about you, why, who sees it, and how to download or delete it.",
  TERMS: "The terms for using Instik.",
  REFUNDS: "How cancelling works and how to ask for a refund.",
  IMPRINT: "Who is behind Instik and how to contact us.",
};

export const kindForSlug = (slug: string): LegalKind | undefined => LEGAL_KINDS.find((k) => LEGAL_SLUGS[k] === slug);

export const PLACEHOLDER_NOTICE = "Draft. This text is a placeholder and will be replaced with lawyer-approved wording before launch.";

export const PLACEHOLDERS: Record<LegalKind, string> = {
  PRIVACY: `## Who we are
[Lawyer-approved text: the company behind Instik, address, and how to contact us about privacy.]

## What we collect
[Lawyer-approved text: account details, watching time, payments handled by Stripe, emails.]

## Why we use it
[Lawyer-approved text: the purpose and legal basis for each kind of data.]

## Who we share it with
[Lawyer-approved text: Stripe, Mux, Vercel, Neon, Resend and Google sign-in, and why.]

## How long we keep it
[Lawyer-approved text: retention periods, including invoices kept by Stripe for accounting.]

## Your rights
You can download your data or delete your account at any time from Settings. [Lawyer-approved text: other rights and how to complain to the supervisory authority.]
`,
  TERMS: `## Using Instik
[Lawyer-approved text: who may use Instik, the account, and acceptable use.]

## Full access and payment
[Lawyer-approved text: what Full access includes, the price and billing period, and how renewal works.]

## Content
[Lawyer-approved text: what is on the site, creators, and what learners may and may not do with it.]

## Changes and ending
[Lawyer-approved text: how these terms can change and how an account ends.]
`,
  REFUNDS: `## Cancelling
You can cancel at any time from Settings. Your Full access stays until the end of the period you have paid for, and your hours stay with you. We do not refund part of a period you have already paid for.

## Asking for a refund
[Lawyer-approved text: when a refund is possible, the legal right of withdrawal, and how to ask.]
`,
  IMPRINT: `## Who runs Instik
[Lawyer-approved text: the company name, legal form, registered address and registration number.]

## Contact
[Lawyer-approved text: an email address and a postal address for questions and legal notices.]
`,
};
