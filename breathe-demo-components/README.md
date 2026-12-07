# Demo HR software: Chargebee payment components demo

A simulated demo with a neutral "Demo HR software" design. It is not affiliated with Breathe HR. The visitor picks a plan on a comparison landing page, enters their details on the next screen, and the server creates a 14-day no-card trial with the Chargebee API. Nothing redirects off the app. Payment methods are added later, in the page, with Chargebee.js Payment Components. Every page carries the simulated-demo banner. No password and no referral code.

| Step | URL | What happens |
| --- | --- | --- |
| 1. Landing page | `/` and `/en-gb/sign-up` | Six plans side by side (price, employee band, features, optional add-on prices), one radio each (Regular pre-selected), monthly/annual toggle, terms, **Start trial**. |
| 2. Details and confirmation | `/trial` | First name, last name, company, email, phone. `POST /customers` then `POST /customers/{id}/subscription_for_items` with `trial_end` (now + 14 days) and no payment method. The confirmation stays on this page. |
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

- `npm run e2e` (mock): landing page, details form, in-app confirmation, then card (decline then success), direct debit and Apple Pay in the simulated component.
- Live against `breathe-demo-test`: a trial customer and `in_trial` subscription were created, and the card component rendered with no CSP violations. Apple Pay and direct debit were reported as not enabled on the site's gateways. A test-card save was not completed: the card number field accepted the Chargebee test number, and the expiry field (a nested gateway frame) was not filled reliably, so no card was saved.

## Layout

```
app/       route handlers and the root layout
cursor/    identity helper (generated; do not edit identity.js)
lib/       config, session, guard, live and mock billing, catalog.json
public/    landing page, trial details, payment demo, css, js
scripts/   e2e-demo.mjs, live-walkthrough.mjs
```
