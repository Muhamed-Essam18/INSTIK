"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { scheduleSwitch, undoSwitch } from "./checkout";
import { billingEnabled } from "./enabled";
import { periodSchema } from "./schemas";
import { settingsPath } from "@/lib/routes";
import { requireLearner } from "@/lib/session";

// The in-app plan switch (FR-031). Only a period (or "undo") is read from the form; prices come from Stripe by lookup key.
// A switch takes effect when the current period ends, with no proration, so nothing is charged by pressing it.

const formSchema = z.object({ intent: z.enum(["switch", "undo"]), period: periodSchema.optional() });

/** Schedules the switch to the other period, or undoes a scheduled one, then returns to settings with a short notice. */
export async function changePlan(formData: FormData): Promise<void> {
  const parsed = formSchema.safeParse({
    intent: formData.get("intent"),
    period: formData.get("period") ?? undefined,
  });
  const learner = await requireLearner(settingsPath());
  if (!parsed.success || !billingEnabled() || (parsed.data.intent === "switch" && !parsed.data.period)) {
    redirect(settingsPath());
  }

  let notice: string;
  try {
    const result =
      parsed.data.intent === "undo" ? await undoSwitch(learner) : await scheduleSwitch(learner, parsed.data.period!);
    notice = result === "scheduled" ? "plan-scheduled" : result === "undone" ? "plan-undone" : "";
  } catch {
    notice = "unavailable";
  }
  redirect(notice ? `${settingsPath()}?billing=${notice}` : settingsPath());
}
