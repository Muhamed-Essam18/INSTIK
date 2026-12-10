"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ownerLegalPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";
import { saveLegalPage } from "./instance";
import { MAX_LEGAL_BODY } from "./service";

// The owner's legal text action: owner role checked again on the server, input validated, actor taken from the session.

export type LegalSaveResult = { ok: true; message: string } | { ok: false; message: string };

const input = z.object({ kind: z.enum(["PRIVACY", "TERMS", "REFUNDS", "IMPRINT"]), body: z.string().max(MAX_LEGAL_BODY), approved: z.boolean() });

export async function saveLegal(raw: unknown): Promise<LegalSaveResult> {
  const actor = await requireOwner(ownerLegalPath());
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "That text is too long or something didn't go through. Please try again." };
  const result = await saveLegalPage(actor, parsed.data);
  if (!result.ok) return { ok: false, message: "That didn't save. Please try again." };
  revalidatePath("/", "layout"); // the public pages show the new text on the next visit
  return { ok: true, message: parsed.data.approved ? "Saved. The page no longer shows the Draft notice." : "Saved. The page still shows the Draft notice until you mark it approved." };
}
