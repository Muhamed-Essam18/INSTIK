import "server-only";
import { env } from "@/lib/env";
import { recordEmailSent } from "@/lib/health/store";
import { privacyPath } from "@/lib/routes";
import { companyAddress, isProduction, siteUrl } from "@/lib/site";
import { sendEmail, type OutgoingEmail } from "./send";

export const emailCommon = () => ({ companyAddress: companyAddress(), privacyUrl: `${siteUrl()}${privacyPath()}` });

/** Sends through Resend with the configured key and sender, and records the outcome for the health page. */
export function send(kind: string, message: OutgoingEmail): Promise<void> {
  const { AUTH_RESEND_KEY, EMAIL_FROM } = env();
  return sendEmail(kind, message, { apiKey: AUTH_RESEND_KEY, from: EMAIL_FROM, production: isProduction(), record: recordEmailSent });
}
