# Quickstart: Validating Production Readiness

Prerequisites: `npm install`, a Neon dev branch, `.env.local` set, `npm run db:migrate`, `npm run import:content` (seeds the seven Egyptian Arabic levels).

1. **Config**: `npm test` (config suite). Then run with `NODE_ENV=production` and each variable removed or malformed in turn, with an `sk_test_` key, and with `BILLING_LIVE=true` plus a test key. Expect refusal naming the variable only.
2. **Health**: sign in as an owner, open `/owner/health`: all services listed, no secret text. Send a Stripe CLI test event and a Mux test event; the last-received times update. A learner and a signed-out visitor get not-found.
3. **Errors**: open `/nope` for the not-found page; force an error (test route behind a flag) and check the page shows a reference that matches one clean log line.
4. **Legal**: footer, sign-up and checkout links work; placeholders show the notice; edit and approve in `/owner/legal`.
5. **GDPR**: as a learner with hours and a test subscription, download data, then delete. Check subscription cancelled in Stripe, sign-in starts fresh, payments and counted views remain without identity, creator earnings unchanged. Try a creator account (refused) and an owner deleting a creator.
6. **Cookies**: browse in a clean profile and compare with the privacy page list; run the cookie test.
7. **Security**: `curl -I` the home page for headers; burst 30 requests at each limited endpoint and expect 429 with a wait time; normal use unaffected.
8. **SEO and previews**: fetch `/sitemap.xml` and `/robots.txt`; open a live video's preview `/videos/arabic-egyptian/<slug>` signed out: title, thumbnail, description, level, host and "Sign in to watch", no player; the watch route redirects to sign-in. Draft, in-review and REMOVED videos return 404 on both routes. Check titles, descriptions and share images (home, library, preview); owner and creator pages are `noindex`.
9. **Free videos and levels**: a level with five live videos: videos 1 to 3 play for a free learner, 4 and 5 locked; reorder, remove and take down one and re-check. Roadmap shows seven levels matching 0/40/120/240/480/800/1200 and says "estimates"; edit a threshold as owner and see it everywhere.
10. **Emails**: request a sign-in link and trigger a billing email; sender is on instik.online, branded, with a plain-text part.
11. **Runbook**: follow `docs/launch.md` through the smoke test.

Gate: `npm run lint && npm run typecheck && npm test && npm run build`.
