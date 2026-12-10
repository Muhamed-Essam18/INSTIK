"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { gateRedirect } from "@/lib/auth/gate";
import { ownerAccountsPath, settingsPath } from "@/lib/routes";
import { getActor, requireOwner } from "@/lib/session";
import { privacyService } from "./instance";

// A person deleting their own account from Settings. The actor comes from the session, never from the input; the typed word is checked
// again on the server. On success the session cookie is removed and the person lands on the home page.

export type DeleteMyAccountResult =
  | { ok: false; message: string };

const input = z.object({ confirm: z.string().max(20) });

const MESSAGES = {
  "confirm-word": "Type DELETE to confirm.",
  "creator-self": "Creator accounts are closed by Instik. Please write to us and we'll take care of it.",
  "owner-account": "This account belongs to the Instik team and can't be deleted here.",
  "billing-unavailable": "We couldn't cancel your subscription just now, so nothing was deleted. Please try again in a little while.",
  "not-found": "That account is already gone.",
  "needs-confirmation": "Please try again.",
} as const;

const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export async function deleteMyAccount(raw: unknown): Promise<DeleteMyAccountResult> {
  const actor = await getActor();
  if (!actor) redirect(gateRedirect(settingsPath(), ""));
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, message: MESSAGES["confirm-word"] };
  const result = await privacyService().deleteAccount(actor, { targetUserId: actor.id, confirm: parsed.data.confirm });
  if (!result.ok) return { ok: false, message: MESSAGES[result.reason] };
  const jar = await cookies();
  for (const name of SESSION_COOKIES) jar.delete(name);
  redirect("/");
}

// ---- The owner's account tools (full control over every account) ----

export type OwnerDeleteResult = { ok: false; message: string; warnings?: string[] };

const ownerInput = z.object({ targetUserId: z.string().min(1).max(64), confirm: z.string().max(20), acknowledgeWarnings: z.boolean().optional() });

const WARNING_TEXT = { "videos-in-review": "This creator has videos waiting for review. They will be taken off the site.", "unpaid-earnings": "This creator has earnings that are not marked as paid." } as const;

export async function deleteAccountAsOwner(raw: unknown): Promise<OwnerDeleteResult> {
  const actor = await requireOwner(ownerAccountsPath());
  const parsed = ownerInput.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Something didn't go through. Please try again." };
  const result = await privacyService().deleteAccount(actor, parsed.data);
  if (result.ok) redirect(ownerAccountsPath());
  if (result.reason === "needs-confirmation") return { ok: false, message: "Please confirm you have read the warnings.", warnings: result.warnings.map((w) => WARNING_TEXT[w]) };
  return { ok: false, message: MESSAGES[result.reason] };
}
