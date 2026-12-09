# Contract: Configuration and Headers

## Production rules (apply only when `VERCEL_ENV=production`; refuse to start, message names the variable and the problem, never a value)

| Variable | Production rule |
|---|---|
| DATABASE_URL, DIRECT_URL | postgres URLs, required |
| AUTH_SECRET | at least 32 characters |
| AUTH_URL / SITE_URL | https, host instik.online |
| AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, AUTH_RESEND_KEY | required |
| EMAIL_FROM | address on instik.online |
| IP_HASH_SALT | at least 16 characters |
| STRIPE_SECRET_KEY | required, must start `sk_live_` (or `rk_live_`) |
| STRIPE_WEBHOOK_SECRET | required |
| BILLING_LIVE | must be `true` in production; in every mode `true` only with a live key and a live key only with `true` |
| MUX_SIGNING_KEY_ID + MUX_SIGNING_PRIVATE_KEY | required together |
| MUX_TOKEN_ID, MUX_TOKEN_SECRET, MUX_WEBHOOK_SECRET | required together |
| BLOB_READ_WRITE_TOKEN | required |
| OWNER_EMAILS | at least one valid email |

Preview and local runs and builds keep today's optional rules and accept test keys. In every mode: `BILLING_LIVE=true` with a non-live key and a live key without `BILLING_LIVE=true` are refused. Production also requires `BILLING_LIVE=true`.

## Response headers

`Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation off), and a `Content-Security-Policy` per research R3 (frame-ancestors none; Stripe, Mux, Google, Vercel Blob allowed; report-only first).
