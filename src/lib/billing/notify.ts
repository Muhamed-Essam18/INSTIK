import { buildPaymentFailedEmail, buildSubscriptionEndedEmail, buildSubscriptionStartedEmail } from "@/emails/billing";
import type { OutgoingEmail } from "@/emails/send";

// Billing emails (spec 017, FR-016): subscription started, payment failed, subscription ended. Sent only the first time Stripe delivers an
// event, never for an account that has no email in the event or on file, and a failure to send never changes the webhook's answer.
// Stripe sends the receipt; these say only what happened to access.

export type NotifyDeps = {
  /** The links and footer, from the site settings. */
  settingsUrl: string;
  libraryUrl: string;
  companyAddress: string;
  privacyUrl: string;
  /** the plan line (for example "Full access, monthly, <price> incl. VAT") for the subscription this event is about, or a plain "Full access". */
  planLabel(subscriptionId: string | undefined): Promise<string>;
  /** The address of the learner linked to a Stripe customer, or null (deleted accounts have none). */
  emailForCustomer(customerId: string): Promise<string | null>;
  send(kind: string, message: OutgoingEmail): Promise<void>;
};

type StripeLike = { type?: unknown; data?: { object?: Record<string, unknown> } };
const text = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);

export async function notifyBilling(event: unknown, firstTime: boolean, deps: NotifyDeps): Promise<"sent" | "skipped" | "failed"> {
  if (!firstTime) return "skipped";
  const e = event as StripeLike;
  const object = e.data?.object ?? {};
  const common = { settingsUrl: deps.settingsUrl, libraryUrl: deps.libraryUrl, companyAddress: deps.companyAddress, privacyUrl: deps.privacyUrl };
  try {
    let to: string | undefined;
    let kind: string;
    let built: Pick<OutgoingEmail, "subject" | "html" | "text">;
    switch (e.type) {
      case "checkout.session.completed": {
        if (object.mode !== "subscription") return "skipped";
        to = text((object.customer_details as { email?: unknown } | undefined)?.email) ?? text(object.customer_email);
        built = buildSubscriptionStartedEmail({ ...common, planLabel: await deps.planLabel(text(object.subscription)) });
        kind = "billing-started";
        break;
      }
      case "invoice.payment_failed": {
        to = text(object.customer_email);
        built = buildPaymentFailedEmail(common);
        kind = "billing-payment-failed";
        break;
      }
      case "customer.subscription.deleted": {
        const customer = text(object.customer);
        to = customer ? ((await deps.emailForCustomer(customer)) ?? undefined) : undefined;
        built = buildSubscriptionEndedEmail(common);
        kind = "billing-ended";
        break;
      }
      default:
        return "skipped";
    }
    if (!to) return "skipped";
    await deps.send(kind, { to, ...built });
    return "sent";
  } catch {
    return "failed";
  }
}
