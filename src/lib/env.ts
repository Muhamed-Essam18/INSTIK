import "server-only";
import { isStrictEnv, problemsMessage, validateEnv, type Env } from "@/lib/env-core";

export type { Env };

/**
 * Parses an environment object. The error names the variables, never their values. The strict production rules apply
 * only when VERCEL_ENV=production (preview and local runs accept test keys); see src/lib/env-core.ts.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = validateEnv(source, { strict: isStrictEnv(source) });
  if (result.ok) return result.env;
  throw new Error(problemsMessage(result.problems));
}

let cached: Env | undefined;

/** The server environment, parsed on first use (never at import time, so build and tests need no secrets). */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
