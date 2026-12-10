import { renderEmail } from "./layout";

// Billing emails (spec 017). Stripe sends the receipt, so none of these repeats an amount owed, an invoice number or any card detail.
// They only say what happened to access and where to manage it.

type Common = { settingsUrl: string; libraryUrl: string; companyAddress: string; privacyUrl: string };

export function buildSubscriptionStartedEmail(c: Common & { planLabel: string }) {
  const { html, text } = renderEmail({
    preview: "Every video at every stage is open now.",
    heading: "You have full access",
    paragraphs: ["Thanks for subscribing. Every video at every stage is open now. Your receipt from Stripe arrives in a separate email.", `Plan: ${c.planLabel}. Manage or cancel any time from Settings.`],
    button: { label: "Keep watching", href: c.libraryUrl },
    companyAddress: c.companyAddress,
    privacyUrl: c.privacyUrl,
  });
  return { subject: "Welcome to full access", html, text };
}

export function buildPaymentFailedEmail(c: Common) {
  const { html, text } = renderEmail({
    preview: "We couldn't take your payment. Nothing is lost.",
    heading: "We couldn't take your payment",
    paragraphs: ["Your card didn't go through, so we couldn't renew full access yet. Your hours and progress are safe. You can update your payment details from Settings and we'll try again."],
    button: { label: "Update payment details", href: c.settingsUrl },
    note: "If you've already sorted this out, you can ignore this email.",
    companyAddress: c.companyAddress,
    privacyUrl: c.privacyUrl,
  });
  return { subject: "We couldn't take your payment", html, text };
}

export function buildSubscriptionEndedEmail(c: Common) {
  const { html, text } = renderEmail({
    preview: "Your full access has ended. Your hours stay with you.",
    heading: "Your full access has ended",
    paragraphs: ["Your subscription has ended, so the videos beyond the first three of each stage are closed again. Your hours, rhythm and progress stay with you, and you can start again whenever you like."],
    button: { label: "See full access", href: c.settingsUrl },
    companyAddress: c.companyAddress,
    privacyUrl: c.privacyUrl,
  });
  return { subject: "Your full access has ended", html, text };
}
