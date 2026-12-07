# Demo HR software: Chargebee payment components demo

A simulated demo with a neutral "Demo HR software" design. It is not affiliated with Breathe HR and does not copy its pages. The payment step embeds **Chargebee.js Payment Components** in the app's own page. Every page carries an always-visible banner: simulated demo, no real payment (test Chargebee site, test cards only), do not enter real personal or card data. No password is collected.

This is the publish-ready version of the components demo, built the same way as `breathe-demo-hp` (the hosted page version).

| Step | URL | What happens |
| --- | --- | --- |
| 1. Sample sign-up | `/en-gb/sign-up` | Plan picker, optional referral code. The server creates a Chargebee customer, then a 14-day no-card trial subscription (`in_trial`). |
| 2. Payment step | `/account/setup_payment` | The server creates a payment intent; Chargebee.js renders the payment component (card, Apple Pay, direct debit, depending on the site's gateways). On success the server attaches the authorised intent to the customer as the primary payment source. Mock mode renders a labelled, simulated component instead. |

## Run it

Node 18.18+. The app is a Next.js project (static pages in `public/`, API routes as web `Request`/`Response` route handlers in `app/`), so it runs on Cursor's published host and locally.

```bash
npm install
npm run dev               # http://localhost:3000/en-gb/sign-up  (mock mode if no API key)
# or: npm run build && npm start
```

Live mode (site `breathe-demo-test`): set the API key as a per-process env var (or as a bound secret when published). Nothing is written to disk.

```bash
BREATHE_DEMO_FULL_KEY="<full-access key>" npm run dev
```

Config names (see `.env.example`): API key `BREATHE_DEMO_FULL_KEY`, falling back to `BREATHEDEMO_CHARGEBEE_API_KEY`, `BreatheDemo_CHARGEBEE_API_KEY`, `CHARGEBEE_API_KEY`; publishable key `BREATHEDEMO_CHARGEBEE_PUBLISHABLE_KEY` (then older names), required in live mode. The API key is the live/mock switch. `MOCK_MODE=true` forces mock. `PAYMENT_METHODS` picks the methods the component offers (default `card,apple_pay,direct_debit`; `google_pay` is accepted in live mode).

## Hosting and security notes

- Sessions are a signed (HMAC-SHA256), deflated cookie `demo_hr_components_session` (HttpOnly, SameSite=Lax, Secure on HTTPS) holding the sign-up, subscription and current payment intent ids, so any invocation can read it. Nothing is kept in memory between requests. The signing key is derived from `SESSION_SECRET` if set, else from the API key, else a fixed key that is only used in mock mode.
- Mock mode is stateless too: the simulated customer, subscription, payment intent and payment source live inside the same signed cookie.
- The API key is read server-side only and never sent to the browser. The publishable key is sent to the browser for Chargebee.js, which is what publishable keys are for. Because the API key is full-access, publish the app as **private**.
- Live mode refuses to run unless the Chargebee site name ends in `-test`.
- In live mode, the routes that create Chargebee records (`POST /api/signup`, `/api/payment-intent`, `/api/payment-source`) need a verified viewer from the host (`cursor/identity.js`, private/team apps), refuse cross-site requests (`Sec-Fetch-Site`, JSON-only bodies), and are rate limited per viewer with an overall cap per server instance. Mock mode needs no sign-in.
- The payment intent's amount and customer come from the signed session, never from the browser. `POST /api/payment-source` only accepts the payment intent this session created, so a visitor cannot attach someone else's intent.
- `POST /api/mock/authorize` exists only in mock mode (404 in live mode) and only receives brand, last4 and expiry; raw card numbers stay in the simulated component.
- No webhook endpoint and no password field. All values rendered into the pages are HTML-escaped.
- Responses carry a CSP without inline scripts, `X-Frame-Options: DENY`, `nosniff`, a same-origin referrer policy and a Permissions-Policy that only lets Chargebee.js use the Payment Request API. The CSP allows Chargebee.js, hCaptcha and the scripts Chargebee loads for common gateways (Spreedly, Stripe, Braintree, Adyen, Checkout.com, GoCardless, PayPal, Google Pay, Apple Pay), listed in `next.config.mjs`. If the site moves to a gateway not listed, the payment form shows "Error loading gateway script" and the browser console names the domain to add. Chargebee.js's optional Datadog logging script is blocked on purpose; the flow works without it.

## How it maps to Chargebee

1. `POST /api/signup` -> `GET /item_prices/{id}`, `POST /customers` (with `cf_referred_by` only if a referral code was entered), `POST /customers/{id}/subscription_for_items` with `trial_end` = now + 14 days.
2. `POST /api/payment-intent` -> `POST /payment_intents` (customer, amount = plan price x quantity, currency). Chargebee.js uses the intent with the publishable key to render and authorise the payment method.
3. `POST /api/payment-source` -> `POST /payment_sources/create_using_payment_intent` (replaces the primary payment source), then `GET /subscriptions/{id}`. The trial keeps running; Chargebee charges the saved method when it ends.

## Verification

- `npm run e2e` (server running in mock mode; set `BASE_URL`, needs Chrome, `CHROME_PATH` if not `/usr/local/bin/google-chrome`): sign-up with referral, card decline then success, direct debit, Apple Pay, banner and summary assertions.
- Live mode against `breathe-demo-test` was checked in a browser with the CSP above: sign-up created a customer (with `cf_referred_by`) and an `in_trial` subscription, the payment component rendered, and test card 4111 1111 1111 1111 was saved as a valid Visa payment source while the subscription stayed `in_trial`.

## Layout

```
app/       Next.js route handlers (API) and the minimal root layout
cursor/    identity helper for private/team apps (generated; do not edit identity.js)
lib/       config, session cookie, guard, live (official chargebee SDK) and mock billing back ends, catalog.json
public/    signup and setup-payment pages, css, js (checkout, mock payment component)
scripts/   e2e-demo.mjs
```
