"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getLanguageByCode, isAvailable } from "@/lib/languages";
import { ownerLevelsPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";
import { updateLevels } from "./instance";
import { levelsRefusal, levelsSaved } from "./messages";

// The owner's level thresholds action. It checks the owner role again on the server, validates the input, and takes the actor from the session.

export type LevelsResult = { ok: true; message: string } | { ok: false; message: string };

const input = z.object({ languageCode: z.string().min(1).max(20), thresholds: z.array(z.number()).max(7) });

export async function saveLevels(raw: unknown): Promise<LevelsResult> {
  const actor = await requireOwner(ownerLevelsPath());
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Something didn't go through. Please try again." };
  const language = getLanguageByCode(parsed.data.languageCode);
  if (!language || !isAvailable(language)) return { ok: false, message: levelsRefusal("unknown-language") };
  const result = await updateLevels(actor, parsed.data);
  if (!result.ok) return { ok: false, message: levelsRefusal(result.reason) };
  revalidatePath("/learn", "layout");
  return { ok: true, message: levelsSaved };
}
