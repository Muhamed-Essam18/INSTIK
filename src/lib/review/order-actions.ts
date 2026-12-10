"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getLanguageByCode, isAvailable } from "@/lib/languages";
import { ownerVideoOrderPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";
import { reorderLevel } from "./order-instance";
import { reviewService } from "./instance";

// The owner's video-order action: owner role checked again on the server, input validated, actor taken from the session.

export type OrderActionResult = { ok: true; message: string } | { ok: false; message: string };

const input = z.object({
  languageCode: z.string().min(1).max(20),
  level: z.number().int().min(1).max(7),
  orderedVideoIds: z.array(z.string().min(1).max(64)).max(500),
});

const messages = {
  invalid: "Something didn't go through. Please try again.",
  duplicate: "A video appeared twice. Reload the page and try again.",
  changed: "This list changed while you were editing it. Reload the page and try again.",
} as const;

export async function saveVideoOrder(raw: unknown): Promise<OrderActionResult> {
  const actor = await requireOwner(ownerVideoOrderPath());
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, message: messages.invalid };
  const language = getLanguageByCode(parsed.data.languageCode);
  if (!language || !isAvailable(language)) return { ok: false, message: messages.invalid };
  const result = await reorderLevel(actor, parsed.data);
  if (!result.ok) return { ok: false, message: messages[result.reason] };
  revalidatePath("/learn", "layout");
  return { ok: true, message: "Saved. The first three videos of this stage are free." };
}

/** Takes a live video off the site. Owner only; the video keeps its history and learners stop seeing it at once. */
export async function takeVideoOff(raw: unknown): Promise<OrderActionResult> {
  const actor = await requireOwner(ownerVideoOrderPath());
  const parsed = z.object({ videoId: z.string().min(1).max(64), note: z.string().max(2000).optional() }).safeParse(raw);
  if (!parsed.success) return { ok: false, message: messages.invalid };
  const result = await reviewService().takeOffSite(actor, parsed.data);
  if (!result.ok) return { ok: false, message: result.reason === "not-live" ? "That video isn't live any more." : messages.invalid };
  revalidatePath("/learn", "layout");
  return { ok: true, message: "Taken off the site." };
}
