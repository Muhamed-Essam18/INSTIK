import { PRODUCTION_HOST } from "@/lib/env-core";

// One place that sends mail through Resend (spec 017, FR-016). The sender must be on the production domain when this is the production
// site; the result is logged as a kind and a yes or no (never an address) for the owner health page.

export type OutgoingEmail = { to: string; subject: string; html: string; text: string };

/** The address inside "Name <address>", lower-cased. */
export const senderAddress = (from: string) => (/<([^>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase();

/** In production the sender must be an address on instik.online; elsewhere any sender is accepted (the Resend test sender, for example). */
export function senderAllowed(from: string, production: boolean): boolean {
  return !production || senderAddress(from).endsWith(`@${PRODUCTION_HOST}`);
}

export type SendDeps = {
  apiKey: string;
  from: string;
  production: boolean;
  fetch?: typeof fetch;
  record?: (kind: string, ok: boolean) => Promise<void>;
};

/** Sends one email. Throws when the sender is refused or Resend answers with an error; always records the outcome. */
export async function sendEmail(kind: string, message: OutgoingEmail, deps: SendDeps): Promise<void> {
  if (!senderAllowed(deps.from, deps.production)) {
    await deps.record?.(kind, false);
    throw new Error("The sender address is not on the production domain");
  }
  try {
    const response = await (deps.fetch ?? fetch)("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${deps.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: deps.from, to: message.to, subject: message.subject, html: message.html, text: message.text }),
    });
    if (!response.ok) throw new Error(`Resend responded ${response.status}`);
    await deps.record?.(kind, true);
  } catch (error) {
    await deps.record?.(kind, false);
    throw error;
  }
}
