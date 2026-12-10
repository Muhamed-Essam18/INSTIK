import { renderEmail } from "./layout";

export type SignInEmailInput = { url: string; lifetimeMinutes: number; companyAddress: string; privacyUrl: string };

const lifetimeWords = (minutes: number) => (minutes % 60 === 0 ? `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}` : `${minutes} minutes`);

/** The sign-in email: brand header, the link, how long it works, and the "you can ignore this" line. Plain-text part included. */
export function buildSignInEmail({ url, lifetimeMinutes, companyAddress, privacyUrl }: SignInEmailInput) {
  const lifetime = lifetimeWords(lifetimeMinutes);
  const { html, text } = renderEmail({
    preview: `Tap to sign in. The link works once, for ${lifetime}.`,
    heading: "Here's your sign-in link",
    paragraphs: [`Tap the button to sign in to Instik. The link works once and expires in ${lifetime}.`],
    button: { label: "Sign in to Instik", href: url },
    note: "Didn't ask for this? You can ignore this email. Nobody can sign in without the link.",
    companyAddress,
    privacyUrl,
  });
  return { subject: "Your sign-in link for Instik", html, text };
}
