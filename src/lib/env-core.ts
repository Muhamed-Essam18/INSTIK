// Environment rules (spec 017). Pure and importable from scripts: no `server-only`, no process access.
// Problems name the variable and the reason, never a value.
import { z } from "zod";

const postgresUrl = z.string().regex(/^postgres(ql)?:\/\//, "must be a postgres connection string");

const baseSchema = z.object({
  DATABASE_URL: postgresUrl,
  DIRECT_URL: postgresUrl,
  AUTH_SECRET: z.string().min(32),
  AUTH_URL: z.string().min(1).optional(),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  AUTH_RESEND_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  IP_HASH_SALT: z.string().min(16),
  SITE_URL: z.string().min(1).optional(),
  // Billing and signed playback. Optional outside production: with none set, billing is simply off.
  STRIPE_SECRET_KEY: z.string().min(1).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().min(1).optional(),
  BILLING_LIVE: z.literal("true").optional(),
  MUX_SIGNING_KEY_ID: z.string().min(1).optional(),
  MUX_SIGNING_PRIVATE_KEY: z.string().min(1).optional(),
  MUX_TOKEN_ID: z.string().min(1).optional(),
  MUX_TOKEN_SECRET: z.string().min(1).optional(),
  MUX_WEBHOOK_SECRET: z.string().min(1).optional(),
  BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
  OWNER_EMAILS: z.string().optional(),
});

export type Env = z.infer<typeof baseSchema>;
export type EnvProblem = { name: string; reason: string };
export type EnvResult = { ok: true; env: Env } | { ok: false; problems: EnvProblem[] };

export const PRODUCTION_HOST = "instik.online";

/** True only on the production deployment; preview and local runs are never strict. */
export const isStrictEnv = (raw: Record<string, string | undefined>) => raw.VERCEL_ENV === "production";

const isLiveKey = (k: string | undefined) => /^[sr]k_live_/.test(k ?? "");

/** The Stripe key and BILLING_LIVE must agree (used by validateEnv and by scripts/stripe-setup.ts). Returns a reason or null. */
export function billingKeyProblem(key: string | undefined, billingLive: string | undefined): string | null {
  if (isLiveKey(key) && billingLive !== "true") return "STRIPE_SECRET_KEY is a live key, but BILLING_LIVE is not set to true";
  if (billingLive === "true" && key && !isLiveKey(key)) return "BILLING_LIVE is true but STRIPE_SECRET_KEY is not a live key";
  return null;
}

function hostOf(value: string): string | null {
  try {
    return new URL(value).host;
  } catch {
    return null;
  }
}

/** Validates an environment. `strict` is the production rule set (see contracts/config.md). */
export function validateEnv(source: Record<string, string | undefined>, opts: { strict: boolean }): EnvResult {
  // An empty string means "not set" (a blank line in .env.local).
  const raw = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v !== ""));
  const problems: EnvProblem[] = [];
  const parsed = baseSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const name = String(issue.path[0]);
      if (!problems.some((p) => p.name === name)) problems.push({ name, reason: raw[name] === undefined ? "is missing" : issue.message });
    }
    return { ok: false, problems };
  }
  const v = parsed.data;
  const add = (name: string, reason: string) => {
    if (!problems.some((p) => p.name === name)) problems.push({ name, reason });
  };

  // Every mode: a live key needs BILLING_LIVE=true, and BILLING_LIVE=true needs a live key.
  if (isLiveKey(v.STRIPE_SECRET_KEY) && v.BILLING_LIVE !== "true") add("STRIPE_SECRET_KEY", "a live key needs BILLING_LIVE=true");
  if (v.BILLING_LIVE === "true" && v.STRIPE_SECRET_KEY && !isLiveKey(v.STRIPE_SECRET_KEY)) add("BILLING_LIVE", "is true but the Stripe key is not a live key");
  if (v.BILLING_LIVE === "true" && !v.STRIPE_SECRET_KEY) add("BILLING_LIVE", "is true but there is no Stripe key");
  // Mux settings only work in sets.
  if (Boolean(v.MUX_SIGNING_KEY_ID) !== Boolean(v.MUX_SIGNING_PRIVATE_KEY)) {
    add(v.MUX_SIGNING_KEY_ID ? "MUX_SIGNING_PRIVATE_KEY" : "MUX_SIGNING_KEY_ID", "set both Mux signing settings or neither");
  }
  const upload = [v.MUX_TOKEN_ID, v.MUX_TOKEN_SECRET, v.MUX_WEBHOOK_SECRET];
  if (upload.some(Boolean) && !upload.every(Boolean)) {
    add(!v.MUX_TOKEN_ID ? "MUX_TOKEN_ID" : !v.MUX_TOKEN_SECRET ? "MUX_TOKEN_SECRET" : "MUX_WEBHOOK_SECRET", "set all three Mux upload settings or none");
  }

  if (opts.strict) {
    if (!v.STRIPE_SECRET_KEY) add("STRIPE_SECRET_KEY", "is required in production");
    else if (!isLiveKey(v.STRIPE_SECRET_KEY)) add("STRIPE_SECRET_KEY", "must be a live key in production");
    if (!v.STRIPE_WEBHOOK_SECRET) add("STRIPE_WEBHOOK_SECRET", "is required in production");
    if (v.BILLING_LIVE !== "true") add("BILLING_LIVE", "must be true in production");
    for (const name of ["MUX_SIGNING_KEY_ID", "MUX_SIGNING_PRIVATE_KEY", "MUX_TOKEN_ID", "MUX_TOKEN_SECRET", "MUX_WEBHOOK_SECRET", "BLOB_READ_WRITE_TOKEN"] as const) {
      if (!v[name]) add(name, "is required in production");
    }
    for (const name of ["AUTH_URL", "SITE_URL"] as const) {
      const value = v[name];
      if (value && (!value.startsWith("https://") || hostOf(value) !== PRODUCTION_HOST)) add(name, `must be an https address on ${PRODUCTION_HOST}`);
    }
    const from = /<([^>]+)>/.exec(v.EMAIL_FROM)?.[1] ?? v.EMAIL_FROM;
    if (!from.trim().toLowerCase().endsWith(`@${PRODUCTION_HOST}`)) add("EMAIL_FROM", `must be an address on ${PRODUCTION_HOST}`);
    const owners = (v.OWNER_EMAILS ?? "").split(",").map((s) => s.trim()).filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
    if (owners.length === 0) add("OWNER_EMAILS", "needs at least one valid email in production");
  }
  return problems.length ? { ok: false, problems } : { ok: true, env: v };
}

/** The message shown when the app refuses to start: names variables and reasons, never values. */
export function problemsMessage(problems: EnvProblem[]): string {
  return `Missing or invalid environment variables: ${problems.map((p) => p.name).join(", ")} (see .env.example)`;
}
