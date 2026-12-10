# Launch runbook: instik.online

Follow this top to bottom. Each step says where to click or what to run, and what a correct result looks like. Nothing in this file is
secret: it names variables and where their values come from, never the values themselves.

**Never paste into chat, a ticket or a commit:** any value of a variable below, a connection string, a Stripe key or webhook secret, the Mux
signing private key, the Resend key, the Google client secret, `AUTH_SECRET`, `IP_HASH_SALT`, or the contents of `.env` files. Put them only in
Vercel's environment settings (or a password manager). If one leaks, rotate it at its source first, then update Vercel.

Contacts and responsibility: write the names here before launch. Deploys and Vercel: [OWNER NAME]. Stripe, Mux, Resend, Neon accounts: [OWNER NAME]. Legal text: [LAWYER NAME].

---

## 0. Before you start

- [ ] The legal pages have lawyer-approved text pasted in **Owner → Legal pages** and each ticked "approved" (until then visitors see a Draft notice).
- [ ] `docs/product.md` "Still to decide" is settled for: prices (in `src/lib/billing/plans.ts`, no placeholders left), company address, contact email.
- [ ] You have accounts and admin access for: Vercel, Neon, Stripe, Mux, Resend, Google Cloud, and the DNS for `instik.online`.

## 1. Domain and HTTPS (Vercel)

1. Vercel → the project → **Settings → Domains** → add `instik.online` (and `www.instik.online`, redirecting to the main one).
2. At your DNS host add the records Vercel shows. Wait until both domains say **Valid Configuration**.
3. Check: `https://instik.online` opens with a padlock, and `http://instik.online` redirects to https.

## 2. Neon production database

1. Neon console → the project → create a **production branch** from `main` (name it `production`). Keep the development branch separate.
2. **Settings → Backups / History**: set the restore window to at least 7 days (longer if your plan allows).
3. Copy two connection strings from the production branch: the **pooled** one (`DATABASE_URL`) and the **direct** one (`DIRECT_URL`). Both use `sslmode=verify-full`.
4. Apply the migrations to production (from a machine with the repo, with the two variables set only for this command):
   `npm run db:deploy`. Expected: "All migrations have been successfully applied".
5. Import the sample content only if you want it on the live site: `npm run import:content` (it is safe to run twice).
6. **Stages:** open **Owner → Stages** and check the seven thresholds for each available language (Egyptian Arabic starts at 0, 40, 120, 240, 480, 800, 1200 hours). They are estimates; edit them here, never in a file.
7. **Restore test (do once, before launch):** in Neon create a branch from the production branch at a point a few minutes ago; connect a local `.env` to it; run the app and sign in. Delete the test branch. This proves backups can be read.

## 3. Environment variables (Vercel → Settings → Environment Variables, scope: **Production**)

The app refuses to start on production if one is missing or wrong, and the build fails first (`npm run build` runs `scripts/check-env.ts`).
The message names the variable and the problem, never the value.

| Variable | Where the value comes from | Shape |
|---|---|---|
| `DATABASE_URL` | Neon production branch, pooled | `postgresql://…` |
| `DIRECT_URL` | Neon production branch, direct | `postgresql://…` |
| `AUTH_SECRET` | Generate: `npx auth secret` | 32+ characters |
| `AUTH_URL` | Fixed | `https://instik.online` |
| `SITE_URL` | Fixed | `https://instik.online` |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google Cloud (step 7) | client id / secret |
| `AUTH_RESEND_KEY` | Resend (step 6) | `re_…` |
| `EMAIL_FROM` | Fixed | `Instik <hello@instik.online>` (must be on instik.online) |
| `IP_HASH_SALT` | Generate: any random 32+ characters | random |
| `STRIPE_SECRET_KEY` | Stripe live mode (step 4) | `sk_live_…` or `rk_live_…` |
| `STRIPE_WEBHOOK_SECRET` | Stripe live webhook endpoint (step 4) | `whsec_…` |
| `BILLING_LIVE` | Fixed | `true` (required in production) |
| `MUX_SIGNING_KEY_ID`, `MUX_SIGNING_PRIVATE_KEY` | Mux production signing key (step 5) | id / base64 PEM |
| `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET` | Mux production access token and webhook (step 5) | token / secret |
| `BLOB_READ_WRITE_TOKEN` | Vercel → Storage → Blob store | token |
| `OWNER_EMAILS` | The Instik team, comma separated | `a@instik.online,b@instik.online` |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Fixed (shown on error pages and Settings) | `hello@instik.online` |
| `COMPANY_ADDRESS` | Fixed (email footers) | one line |
| `CSP_ENFORCE` | Leave unset first (step 9) | `true` later |

`VERCEL_ENV` is set by Vercel itself; the strict rules apply only when it is `production`. Preview and local runs accept test keys.

## 4. Stripe (live mode)

1. Stripe → switch to **live mode** (top left). Complete account activation if asked.
2. Run the price setup against live: with `STRIPE_SECRET_KEY` (live) and `BILLING_LIVE=true` set for this command only, `node scripts/stripe-setup.ts` (use `--check` first to see what would change). It creates the product, the two prices and the Customer Portal settings from `src/lib/billing/plans.ts`.
3. **Developers → Webhooks → Add endpoint**: URL `https://instik.online/api/stripe/webhook`. Events: `checkout.session.completed`, `customer.subscription.created|updated|deleted`, `invoice.paid`, `invoice.payment_failed`, `subscription_schedule.*`. Copy the **signing secret** into `STRIPE_WEBHOOK_SECRET`.
4. **Settings → Billing → Customer portal**: confirm cancel (at period end) and plan switch are on. **Settings → Emails**: leave Stripe's receipts on (Instik's own emails never repeat the receipt).
5. Check: **Owner → Health** shows Stripe "Live mode", and after step 12 the Stripe webhook shows a last event.

## 5. Mux (production environment)

1. Mux dashboard → create or switch to the **Production** environment.
2. **Settings → Signing keys** → create a key. Put the key id in `MUX_SIGNING_KEY_ID` and the private key (base64 of the PEM) in `MUX_SIGNING_PRIVATE_KEY`.
3. **Settings → Access tokens** → create a token with Mux Video read and write. Put them in `MUX_TOKEN_ID` and `MUX_TOKEN_SECRET`.
4. **Settings → Webhooks** → add `https://instik.online/api/mux/webhook` for the Production environment; copy its signing secret into `MUX_WEBHOOK_SECRET`.
5. Check: **Owner → Health** shows Mux set up. Existing sample videos use placeholder playback ids; real videos come from creators' uploads.

## 6. Resend (email from instik.online)

1. Resend → **Domains** → add `instik.online`. Add the DNS records it shows (SPF, DKIM) at your DNS host. Wait for **Verified**.
2. Add a DMARC record (`_dmarc.instik.online`, TXT): start with `v=DMARC1; p=none; rua=mailto:[REPORT ADDRESS]`, tighten to `quarantine` once reports look clean.
3. Create an API key (sending access) → `AUTH_RESEND_KEY`. The sender is `EMAIL_FROM`.
4. Check: after deploy, request a sign-in link to your own address. It arrives from `hello@instik.online`, with the Instik header, and is not in spam. **Owner → Health** shows the last email as sent.

## 7. Google sign-in (publish the OAuth app)

1. Google Cloud console → the project → **APIs & Services → OAuth consent screen**: set app name, support email, logo, home page `https://instik.online`, privacy and terms links (`/privacy`, `/terms`), authorised domain `instik.online`.
2. **Publish app** (move from Testing to In production). Until published, only test users can sign in with Google.
3. **Credentials → your OAuth client → Authorised redirect URIs**: add `https://instik.online/api/auth/callback/google`. Authorised JavaScript origin: `https://instik.online`.
4. Put the client id and secret in `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.

## 8. First owner

Put your email in `OWNER_EMAILS`, redeploy, sign in with that address, and open `https://instik.online/owner`. You should see the owner panel. A learner or creator gets a not-found page there.

## 9. Deploy, then turn on the CSP

1. Merge to `main`; Vercel deploys. The build runs `scripts/check-env.ts` first; if it fails, read the variable names it prints and fix them in Vercel.
2. The Content-Security-Policy is sent as **report-only** at first. Browse the whole site (library, a video, sign-in with Google, checkout, settings, owner and creator areas) and watch Vercel logs for `csp-violation` lines (they name the directive and the blocked host only). Fix any real ones in `src/lib/security/headers.ts`.
3. When there are no real violations, set `CSP_ENFORCE=true` in Vercel and redeploy. If something breaks, remove it and redeploy: that is the rollback.

## 10. Smoke test (tick each; do it on the live site)

- [ ] **Owner → Health** says "All set" (Stripe live, Mux, Resend, database, webhooks). Webhook rows say "never" until step 5 below; that is fine.
- [ ] Sign in by email link: it arrives from `hello@instik.online` and works once.
- [ ] Sign in with Google (use a normal Google account, not a listed test user).
- [ ] Subscribe with a real small payment (use the smallest plan), see Full access in Settings, check Health shows a Stripe event, then refund it in Stripe and cancel in Settings → Manage subscription.
- [ ] As a creator (invite one from Owner → Creators): upload a video, see it reach In review, approve it with a stage, see it live.
- [ ] Play a video as a signed-in learner; check hours count after a minute.
- [ ] Open `https://instik.online/videos/arabic-egyptian/<a live video>` signed out: preview shows, "Sign in to watch" works. A Draft video's address gives the friendly 404.
- [ ] Paste the home page and a video preview into a share-preview tool (or a chat app): title, description and image look right.
- [ ] Open a wrong address: the friendly 404 shows, with links home and to the library.
- [ ] Settings → **Download my data**: a JSON file arrives.
- [ ] Make a throwaway account, then Settings → **Delete my account** (type DELETE): you land on the home page signed out, any subscription is cancelled, and signing in again makes a brand-new account.
- [ ] `https://instik.online/robots.txt` and `/sitemap.xml` load; the sitemap lists live video previews and legal pages only.
- [ ] Response headers (browser dev tools → Network → the page): `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and the CSP.

## 11. Rollback and trouble

- **Bad deploy:** Vercel → Deployments → the last good one → **Promote to Production**.
- **Bad migration:** do not edit applied migrations. Restore from Neon (a branch at a time before the change), point `DATABASE_URL` and `DIRECT_URL` at it, redeploy, and write down what happened.
- **Stripe or Mux down:** the app keeps working; payments or uploads show a calm "try again" message. Check their status pages first.
- **Leaked secret:** rotate it at its source, update Vercel, redeploy, then review logs for misuse.
- **Wrong account deleted:** deletions cannot be undone in the app. Use a Neon point-in-time branch to read the lost rows and recover by hand.

## 12. Migration check against real data (do before launch)

Run the spec 017 migration on a Neon branch copied from real data and check: nobody lost hours (compare each learner's total hours before and after), every live video is still reachable, and each stage has a free set of at most three per language. Record the result (date, branch, who) here: [NOT YET RUN].

## Open items

- Move the CSP from `'unsafe-inline'` to nonces. Nonces need dynamic rendering of every page; revisit if partial prerendering is dropped.
- A not-live video's preview address shows the friendly not-found page with a `noindex` tag, but the HTTP status is 200. A real 404 was tried (blocking route, no Suspense in the page) and does not work: the prerendered app shell is sent before the lookup runs. The address is never in the sitemap.
- Deleting a creator deletes their host photo and their videos' thumbnails from the image store and anonymises their name in the video and thumbnail history ("Former host"). If an image cannot be deleted the account is still deleted; check the logs for `privacy-blob-cleanup-failed`.
- Verify the CSP in a real browser (video playback, creator uploads to Mux, Google sign-in, Stripe redirects, fonts, images) before setting `CSP_ENFORCE=true`.
