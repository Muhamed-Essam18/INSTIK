import "server-only";
import { z } from "zod";

const postgresUrl = z.string().regex(/^postgres(ql)?:\/\//, "must be a postgres connection string");

const envSchema = z.object({
  DATABASE_URL: postgresUrl,
  DIRECT_URL: postgresUrl,
  AUTH_SECRET: z.string().min(32),
  AUTH_URL: z.string().min(1).optional(),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  AUTH_RESEND_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  IP_HASH_SALT: z.string().min(16),
  // Billing and signed playback. All optional: with none set, billing is simply off.
  STRIPE_SECRET_KEY: z.string().min(1).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().min(1).optional(),
  BILLING_LIVE: z.literal("true").optional(),
  MUX_SIGNING_KEY_ID: z.string().min(1).optional(),
  MUX_SIGNING_PRIVATE_KEY: z.string().min(1).optional(),
  // Creator uploads: Mux API access (create direct uploads, delete assets) and the webhook signing secret; all three or none.
  MUX_TOKEN_ID: z.string().min(1).optional(),
  MUX_TOKEN_SECRET: z.string().min(1).optional(),
  MUX_WEBHOOK_SECRET: z.string().min(1).optional(),
  // Vercel Blob read/write token for host photos.
  BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
  // Comma-separated emails of the Instik team. They get the owner role. Optional: unset means no owners.
  OWNER_EMAILS: z.string().optional(),
}).superRefine((value, ctx) => {
  // Test-mode keys only until launch: a live key needs an explicit BILLING_LIVE=true.
  // (scripts/stripe-setup.ts repeats this check because it cannot import this server-only module; keep them in step.)
  if (/^[sr]k_live_/.test(value.STRIPE_SECRET_KEY ?? "") && value.BILLING_LIVE !== "true") {
    ctx.addIssue({ code: "custom", path: ["STRIPE_SECRET_KEY"], message: "a live key needs BILLING_LIVE=true" });
  }
  // The two Mux signing settings only work as a pair.
  if (Boolean(value.MUX_SIGNING_KEY_ID) !== Boolean(value.MUX_SIGNING_PRIVATE_KEY)) {
    const missing = value.MUX_SIGNING_KEY_ID ? "MUX_SIGNING_PRIVATE_KEY" : "MUX_SIGNING_KEY_ID";
    ctx.addIssue({ code: "custom", path: [missing], message: "set both Mux signing settings or neither" });
  }
  // The three Mux upload settings only work together.
  const uploadSettings = [value.MUX_TOKEN_ID, value.MUX_TOKEN_SECRET, value.MUX_WEBHOOK_SECRET];
  if (uploadSettings.some(Boolean) && !uploadSettings.every(Boolean)) {
    const name = !value.MUX_TOKEN_ID ? "MUX_TOKEN_ID" : !value.MUX_TOKEN_SECRET ? "MUX_TOKEN_SECRET" : "MUX_WEBHOOK_SECRET";
    ctx.addIssue({ code: "custom", path: [name], message: "set all three Mux upload settings or none" });
  }
});

export type Env = z.infer<typeof envSchema>;

/** Parses an environment object. The error names the variables, never their values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // An empty string means "not set" (a blank line in .env.local).
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v !== ""));
  const result = envSchema.safeParse(cleaned);
  if (result.success) return result.data;
  const names = [...new Set(result.error.issues.map((i) => String(i.path[0])))];
  throw new Error(`Missing or invalid environment variables: ${names.join(", ")} (see .env.example)`);
}

let cached: Env | undefined;

/** The server environment, parsed on first use (never at import time, so build and tests need no secrets). */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
