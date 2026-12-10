export const siteName = "Instik";
export const tagline = "Your scroll time, but it counts.";

/** The public address of the site. Reads the environment directly so `next build` needs no secrets. */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  if (env.SITE_URL) return env.SITE_URL.replace(/\/+$/, "");
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

/** True on the production deployment only (preview and local are not production). */
export function isProduction(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === "production";
}

/** The address people write to (creators closing an account, legal questions). A placeholder until NEXT_PUBLIC_CONTACT_EMAIL is set (it is public, so the error pages can show it). */
export function contactEmail(override?: string): string {
  // Read directly (not through a copied env object) so the browser build can inline the public variable.
  return (override ?? process.env.NEXT_PUBLIC_CONTACT_EMAIL)?.trim() || "[CONTACT EMAIL]";
}

/** The company's postal address for email footers. A placeholder until COMPANY_ADDRESS is set. */
export function companyAddress(env: Record<string, string | undefined> = process.env): string {
  return env.COMPANY_ADDRESS?.trim() || "[COMPANY ADDRESS]";
}
