// Security response headers (spec 017, research R3). Pure: `next.config.ts` calls it, and a test checks the result.
//
// The CSP has no nonces on purpose: a nonce makes every page dynamic and would turn off the partial prerendering this app relies on.
// Scripts therefore allow 'unsafe-inline' (Next's own bootstrap scripts are inline). This is the weakest part of the policy and is an
// open item in docs/launch.md ("move the CSP to nonces"). The rest (frame-ancestors, object-src, base-uri, form-action, a short list of
// hosts for images, media and connections) still stops framing, plugin content and data going to unexpected places.
// The policy is sent as Content-Security-Policy-Report-Only until CSP_ENFORCE=true, so a mistake shows up as a log line, not a broken page.

export type HeaderEntry = { key: string; value: string };

export const CSP_REPORT_PATH = "/api/csp-report";

/** Hosts the site talks to. Keep this list short and exact; every entry says why it is here. */
const MUX_MEDIA = ["https://stream.mux.com", "https://*.mux.com"]; // HLS playlists and segments
const MUX_DATA = ["https://*.litix.io"]; // Mux Data quality beacons (no cookies: the player sets disableCookies)
const MUX_IMAGES = ["https://image.mux.com"]; // video frames used as thumbnails
const UPLOADS = ["https://storage.googleapis.com", "https://*.amazonaws.com"]; // Mux direct upload links point at the host's storage
const BLOB = ["https://*.public.blob.vercel-storage.com"]; // host photos and thumbnails
const GOOGLE_PHOTOS = ["https://lh3.googleusercontent.com"]; // sign-in profile photos
const REDIRECT_TARGETS = ["https://checkout.stripe.com", "https://billing.stripe.com", "https://accounts.google.com"]; // forms and redirects that leave the site

export function contentSecurityPolicy({ production }: { production: boolean }): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(production ? [] : ["'unsafe-eval'"])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...MUX_IMAGES, ...BLOB, ...GOOGLE_PHOTOS],
    "media-src": ["'self'", "blob:", ...MUX_MEDIA],
    "connect-src": ["'self'", ...MUX_MEDIA, ...MUX_DATA, ...UPLOADS, ...BLOB],
    "font-src": ["'self'", "data:"],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'", ...REDIRECT_TARGETS],
    "report-uri": [CSP_REPORT_PATH],
  };
  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (production) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function securityHeaders(options: { production: boolean; enforceCsp: boolean }): HeaderEntry[] {
  const { production, enforceCsp } = options;
  return [
    ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    { key: enforceCsp ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only", value: contentSecurityPolicy({ production }) },
  ];
}
