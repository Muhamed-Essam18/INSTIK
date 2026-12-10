import type { Instrumentation } from "next";

export async function register() {
  // A misconfigured deployment should fail when the server starts, not when the first learner signs in.
  // In production this also applies the strict rules (spec 017): a test Stripe key or a missing live setting refuses to start.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { env } = await import("@/lib/env");
    env();
    // The price config must be consistent (both amounts or neither, yearly cheaper than twelve months) before any page shows it.
    const { validateBilling } = await import("@/lib/billing/plans");
    validateBilling();
  }
}

/**
 * Every server error is logged here with the time, the route (never the address with its query), the error's name, its digest and the
 * kind of route. The message and stack are never logged: they can hold an email, a token or a connection string (spec 017, FR-011).
 * The digest is the same short reference a visitor sees on the error page.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { safeLog } = await import("@/lib/log");
  const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
  safeLog("request-error", {
    path: context.routePath || request.path,
    errorName: error instanceof Error ? error.name : typeof error,
    digest,
    kind: context.routeType,
  });
};
