"use server";

import { headers } from "next/headers";
import { signIn, signOut } from "@/auth";
import { isStaffPath, sanitiseReturnTo } from "@/lib/auth/return-to";
import { checkAndRecordSend } from "@/lib/auth/throttle";
import { checkAndRecord, rateKey } from "@/lib/ratelimit";
import { parseEmail } from "@/lib/auth/email";
import { libraryPath, onboardingFinishPath } from "@/lib/routes";
import { defaultLanguage } from "@/lib/languages";

export type EmailLinkResult = { ok: true } | { ok: false; code: "invalid-email" | "too-many" | "failed" };

const fallbackReturn = () => libraryPath(defaultLanguage.slug);

/** The visitor's address as the proxy reports it, or "unknown". Only ever used as a salted hash. */
const visitorOf = async () => (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/** Learners go through the finish step (it turns their onboarding choices into a profile); invitees and the team go straight back. */
const afterSignIn = (returnTo: string) => (isStaffPath(returnTo.split("?")[0]) ? returnTo : onboardingFinishPath(returnTo));

/**
 * Sends a single-use sign-in link. The answer is the same whether or not the address already has an account,
 * so nobody can use this to find out who is registered.
 */
export async function requestEmailLink(input: { email: unknown; returnTo?: unknown }): Promise<EmailLinkResult> {
  const email = parseEmail(input.email);
  if (!email) return { ok: false, code: "invalid-email" };

  const visitor = await visitorOf();
  // The short window (10 per 10 minutes per visitor) on top of the existing hourly rules.
  const burst = await checkAndRecord("signin", rateKey("visitor", visitor));
  if (!burst.ok) return { ok: false, code: "too-many" };
  const limit = await checkAndRecordSend(email, visitor);
  if (!limit.ok) return limit;

  const returnTo = sanitiseReturnTo(input.returnTo, fallbackReturn());
  try {
    await signIn("resend", { email, redirect: false, redirectTo: afterSignIn(returnTo) });
  } catch {
    return { ok: false, code: "failed" };
  }
  return { ok: true };
}

/** Starts Google sign-in; Google sends the learner back to the finish page, which returns them to `returnTo`. */
export async function signInWithGoogle(input: { returnTo?: unknown }): Promise<{ ok: false; code: "too-many" } | void> {
  // Google's own callback is not limited separately; this entry action is the place to slow down someone hammering sign-in.
  const burst = await checkAndRecord("signin", rateKey("visitor", await visitorOf()));
  if (!burst.ok) return { ok: false, code: "too-many" };
  const returnTo = sanitiseReturnTo(input.returnTo, fallbackReturn());
  await signIn("google", { redirectTo: afterSignIn(returnTo) });
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}
