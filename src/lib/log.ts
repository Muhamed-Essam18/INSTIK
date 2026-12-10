// Safe server logging (spec 017). Only allow-listed fields are written, and values are scrubbed of anything that looks
// like an email, a token or a connection string. One JSON line to stdout, so Vercel keeps it as a structured log.

const ALLOWED = new Set(["path", "errorName", "digest", "kind", "ms", "status", "provider"]);

const EMAIL = /[^\s@"']+@[^\s@"']+\.[^\s@"']+/g;
const URL_WITH_SECRET = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"']+/gi;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const LONG_TOKEN = /\b[A-Za-z0-9_\-+/=]{24,}\b/g;

/** Removes anything that could identify a person or carry a secret. */
export function scrub(value: string): string {
  return value
    .replace(URL_WITH_SECRET, "[url]")
    .replace(BEARER, "[token]")
    .replace(EMAIL, "[email]")
    .replace(LONG_TOKEN, "[token]");
}

/** A route path without its query string or fragment. */
const pathOnly = (p: string) => p.split(/[?#]/)[0];

export function safeFields(fields: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!ALLOWED.has(k)) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "string") out[k] = scrub(k === "path" ? pathOnly(v) : v).slice(0, 200);
  }
  return out;
}

export function safeLog(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event: scrub(event).slice(0, 80), at: new Date().toISOString(), ...safeFields(fields) }));
}

/** The short reference a visitor can quote to the team (the framework's own digest, or none). */
export function errorReference(digest: string | undefined | null): string | null {
  if (!digest) return null;
  const clean = digest.replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
  return clean || null;
}
