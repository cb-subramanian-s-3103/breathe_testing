# Demo HR software: Chargebee payment components demo

A simulated demo with a neutral "Demo HR software" design. It is not affiliated with Breathe HR. The visitor picks a monthly plan and enters their details on one sign-up card, and the server creates a 14-day no-card trial with the Chargebee API. The create-password field is checked in the browser only: it is not sent, not stored, and not passed to Chargebee. An optional referral code is kept in the customer metadata. Nothing redirects off the app. Payment methods are added later, in the page, with Chargebee.js Payment Components. Every page carries the simulated-demo banner.

| Step | URL | What happens |
| --- | --- | --- |
| 1. Sign-up | `/` and `/en-gb/sign-up` | Name, email and company, then six monthly plan cards (Pro pre-selected, blue border on the selected card), contact number, create password, how they heard about us, optional referral code, terms, **Start your 14-day free trial**. |
| 2. Trial | `POST /api/signup` | `POST /customers` then `POST /customers/{id}/subscription_for_items` with `trial_end` (now + 14 days) and no payment method. The browser then opens the payment page. |
| 3. Payment demo | `/payment-demo` | Chargebee.js payment component for the trial customer in the signed session. Card, and Apple Pay or direct debit only when the site's gateways offer them; otherwise the page says so. Saving attaches the authorised payment intent as the primary payment source. Mock mode uses a labelled simulated component. |

## Run it

Node 18.18+.

```bash
npm install
npm run dev               # http://localhost:3000/en-gb/sign-up  (mock if no API key)
```

Live mode (site `breathe-demo-test`): set `BREATHE_DEMO_FULL_KEY` and `BREATHEDEMO_CHARGEBEE_PUBLISHABLE_KEY` as env vars. See `.env.example`.

## Safeguards

- Signed cookie `bdc_demo_session` (HMAC-SHA256 from `SESSION_SECRET` or the API key; mock mode with neither uses a random per-process key, never a fixed string). It holds the plan, customer and subscription ids. In live mode the payment routes also require the signed-in viewer to be the one who created the trial.
- Viewer check, cross-site refusal and rate limit run before the body is read on the routes that create Chargebee records. Live mode refuses a site name that does not end in `-test`.
- Strict CSP on every page. Only `/payment-demo` allows Chargebee.js, hCaptcha and the gateway script hosts the component loads.
- The API key stays on the server. The publishable key is sent to the browser for Chargebee.js. Publish as **private**.

## Verification

- `npm run e2e` (mock): the sign-up card (password is not posted), then card (decline then success), direct debit and Apple Pay in the simulated component.
- Live against `breathe-demo-test`: a trial customer and `in_trial` subscription were created, and the card component rendered with no CSP violations. Apple Pay and direct debit were reported as not enabled on the site's gateways. A test-card save was not completed: the card number field accepted the Chargebee test number, and the expiry field (a nested gateway frame) was not filled reliably, so no card was saved.

## Layout

```
app/       route handlers and the root layout
cursor/    identity helper (generated; do not edit identity.js)
lib/       config, session, guard, live and mock billing, catalog.json
public/    sign-up card, payment demo, css, js
scripts/   e2e-demo.mjs, live-walkthrough.mjs
```
