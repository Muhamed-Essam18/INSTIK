import type { Actor } from "@/lib/roles/actor";
import { ForbiddenError } from "@/lib/roles/forbidden";

// The owner health page (spec 017): is each service set up, which mode, and when did it last get an event. Booleans, modes and times only:
// never a key, a secret, an address or a connection string, even though the environment holds them.

export type HealthStatus = "ok" | "missing" | "warning";
export type HealthItem = { key: string; label: string; status: HealthStatus; detail: string; lastEvent: Date | null };
export type HealthView = { overall: "ok" | "attention"; summary: string; items: HealthItem[]; checkedAt: Date };

export type HealthDeps = {
  /** The raw environment. Only whether a value is set (and the Stripe key's prefix) is ever read from it. */
  env: Record<string, string | undefined>;
  pingDatabase(): Promise<boolean>;
  lastWebhookSeen(): Promise<{ STRIPE: { at: Date; kind: string | null } | null; MUX: { at: Date; kind: string | null } | null }>;
  lastEmailSent(): Promise<{ at: Date; ok: boolean } | null>;
  now?: () => Date;
};

const set = (v: string | undefined) => Boolean(v && v.trim() !== "");

export function createHealthService(deps: HealthDeps) {
  async function health(actor: Actor | null | undefined): Promise<HealthView> {
    if (!actor || actor.role !== "owner") throw new ForbiddenError();
    const { env } = deps;
    const [dbOk, hooks, mail] = await Promise.all([deps.pingDatabase(), deps.lastWebhookSeen(), deps.lastEmailSent()]);
    const items: HealthItem[] = [];

    // Stripe: configured, which mode, and the webhook.
    const key = env.STRIPE_SECRET_KEY ?? "";
    const stripeSet = set(key);
    const live = /^[sr]k_live_/.test(key);
    const production = env.VERCEL_ENV === "production";
    items.push({
      key: "stripe",
      label: "Stripe",
      status: !stripeSet ? "missing" : production && !live ? "warning" : "ok",
      detail: !stripeSet ? "Not set up." : live ? "Live mode." : production ? "Test mode, but this is the production site." : "Test mode.",
      lastEvent: null,
    });
    items.push({
      key: "stripe-webhook",
      label: "Stripe webhook",
      status: !set(env.STRIPE_WEBHOOK_SECRET) ? "missing" : hooks.STRIPE ? "ok" : "warning",
      detail: !set(env.STRIPE_WEBHOOK_SECRET) ? "Signing secret not set." : hooks.STRIPE ? `Last event: ${hooks.STRIPE.kind ?? "unknown"}.` : "Set up, but no event has arrived yet.",
      lastEvent: hooks.STRIPE?.at ?? null,
    });

    // Mux: playback signing, uploads, webhook.
    const signing = set(env.MUX_SIGNING_KEY_ID) && set(env.MUX_SIGNING_PRIVATE_KEY);
    const uploads = set(env.MUX_TOKEN_ID) && set(env.MUX_TOKEN_SECRET) && set(env.MUX_WEBHOOK_SECRET);
    items.push({ key: "mux", label: "Mux video", status: signing && uploads ? "ok" : "missing", detail: signing && uploads ? "Playback signing and uploads are set up." : `${signing ? "" : "Playback signing is not set. "}${uploads ? "" : "Uploads are not set."}`.trim(), lastEvent: null });
    items.push({
      key: "mux-webhook",
      label: "Mux webhook",
      status: !set(env.MUX_WEBHOOK_SECRET) ? "missing" : hooks.MUX ? "ok" : "warning",
      detail: !set(env.MUX_WEBHOOK_SECRET) ? "Signing secret not set." : hooks.MUX ? `Last event: ${hooks.MUX.kind ?? "unknown"}.` : "Set up, but no event has arrived yet.",
      lastEvent: hooks.MUX?.at ?? null,
    });

    // Resend (email).
    const resend = set(env.AUTH_RESEND_KEY) && set(env.EMAIL_FROM);
    items.push({
      key: "resend",
      label: "Email (Resend)",
      status: !resend ? "missing" : mail && !mail.ok ? "warning" : "ok",
      detail: !resend ? "Not set up." : mail ? (mail.ok ? "Last email was sent." : "The last email failed to send.") : "Set up, no email sent yet.",
      lastEvent: mail?.at ?? null,
    });

    items.push({ key: "database", label: "Database", status: dbOk ? "ok" : "warning", detail: dbOk ? "Reachable." : "Not reachable right now.", lastEvent: null });
    items.push({ key: "blob", label: "Image storage", status: set(env.BLOB_READ_WRITE_TOKEN) ? "ok" : "missing", detail: set(env.BLOB_READ_WRITE_TOKEN) ? "Set up." : "Not set up.", lastEvent: null });

    const problems = items.filter((i) => i.status !== "ok");
    return {
      overall: problems.length === 0 ? "ok" : "attention",
      summary: problems.length === 0 ? "All set." : `Needs attention: ${problems.map((p) => p.label).join(", ")}.`,
      items,
      checkedAt: (deps.now ?? (() => new Date()))(),
    };
  }
  return { health };
}
