# Demo HR software: Chargebee hosted page demo

A simulated demo with a neutral "Demo HR software" design. It is not affiliated with Breathe HR and does not copy its pages. It sends the visitor to **Chargebee's own hosted page** (full-page redirect) to add a payment method. Every page carries an always-visible banner: simulated demo, no real payment (test Chargebee site, test cards only), do not enter real personal or card data. No password is collected.

| Step | URL | What happens |
| --- | --- | --- |
| 1. Sample sign-up | `/en-gb/sign-up` | Plan picker, optional referral code. The server creates a Chargebee customer, then a 14-day no-card trial subscription (`in_trial`). |
| 2. Purchase step | `/account/setup_payment` | Summary of the sample trial. "Add payment method" calls the server, which creates a **hosted page**; the browser is redirected to it. |
| 3. Chargebee hosted page | `https://<site>.chargebee.com/...` | Full-page Chargebee UI to add a card, wallet or direct debit. Mock mode serves a labelled, simulated page at `/mock-chargebee/pages/:id`. |
| 4. Return | `/account/payment/return` -> `/account/thank-you` | Chargebee redirects back. The server re-reads the hosted page, subscription, customer and payment sources from the API and the thank-you page shows the resulting state. |

## Run it

Node 18.18+. The app is a Next.js project (static pages in `public/`, API routes as web `Request`/`Response` route handlers in `app/`), so it runs on Cursor's published host and locally.

```bash
npm install
npm run dev               # http://localhost:8080/en-gb/sign-up  (mock mode if no API key)
# or: npm run build && npm start
```

Live mode (site `breathe-demo-test`): set the API key as a per-process env var (or as a bound secret when published). Nothing is written to disk.

```bash
BREATHE_DEMO_FULL_KEY="<full-access key>" npm run dev
```

Config names (see `.env.example`): API key `BREATHE_DEMO_FULL_KEY`, falling back to `BREATHEDEMO_CHARGEBEE_API_KEY`, `BreatheDemo_CHARGEBEE_API_KEY`, `CHARGEBEE_API_KEY`; publishable key `BREATHEDEMO_CHARGEBEE_PUBLISHABLE_KEY` (then older names; not used in the browser by this flow). The API key is the live/mock switch. `MOCK_MODE=true` forces mock.

**Port:** Chargebee only accepts `redirect_url` ports 80, 443, 8080 and 8443, so local dev uses `8080`. When published, the `redirect_url` is `https://<request host>/account/payment/return`, taken from the request (`X-Forwarded-Host`/`Host`), never localhost. `PUBLIC_BASE_URL` overrides it if ever needed.

## Hosting notes (stateless)

- Sessions are a signed (HMAC-SHA256), deflated cookie `bhr_demo_session` holding the sign-up, subscription and hosted page ids, so any invocation can read it. Nothing is kept in memory between requests. The signing key is derived from `SESSION_SECRET` if set, else from the API key, else a fixed key that is only used in mock mode.
- Mock mode is stateless too: the simulated customer, subscription, hosted page and payment source live inside the same signed cookie.
- Pretty URLs (`/en-gb/sign-up`, `/account/setup_payment`, `/account/thank-you`, `/mock-chargebee/pages/:id`) are rewrites to the static pages in `next.config.mjs`.
- No password is collected, and the pages use a neutral design with a banner on every page stating it is a simulated demo.
- Live mode refuses to run unless the Chargebee site name ends in `-test`.
- Responses carry a strict CSP, `X-Frame-Options: DENY`, `nosniff` and a same-origin referrer policy.
- In live mode, `POST /api/signup` and `POST /api/hosted-page` need a verified viewer from the host (`cursor/identity.js`, private/team apps), refuse cross-site requests, and are rate limited per viewer (10 per 10 minutes) with an overall cap (100 per hour, per server instance). Mock mode needs no sign-in.
- The API key is read server-side only and never sent to the browser. Because it is full-access, publish the app as **private**.

## How it maps to Chargebee

1. `POST /api/signup` -> `POST /customers` (with `cf_referred_by` only if a referral code was entered) -> `POST /customers/{id}/subscription_for_items` with `trial_end` = now + 14 days.
2. `POST /api/hosted-page` -> `POST /hosted_pages/manage_payment_sources` with `customer[id]` and `redirect_url=<origin>/account/payment/return`. Only the returned `url` goes to the browser; the API key never leaves the server.
3. `GET /account/payment/return` -> `GET /hosted_pages/{id}` (id taken from the server-side session, never from the query string) -> redirect to the thank-you page.
4. `GET /api/thank-you` -> `GET /subscriptions/{id}`, `GET /customers/{id}`, `GET /payment_sources?customer_id[is]=...`, `GET /hosted_pages/{id}`.

**Why `manage_payment_sources`:** the subscription already exists in trial, so the visitor only needs to add a payment method. The alternative, `checkout_existing_for_items`, is a checkout that would take payment/activate the subscription. Adding a payment source leaves the trial running and Chargebee charges the saved method when it ends.

**Referral code:** optional field on sign-up, trimmed, max 50 characters (client `maxlength` and server cap), stored on the customer as custom field `cf_referred_by`, sent only when non-empty.

## Difference from the components version

| | Components demo | This demo (hosted pages) |
| --- | --- | --- |
| Payment UI | Chargebee.js Payment Components embedded in a page | Chargebee's hosted page, full-page redirect |
| Browser needs | Publishable key + Chargebee.js | Nothing from Chargebee, only a redirect URL |
| Server calls | `payment_intents`, `payment_sources/create_using_payment_intent` | `hosted_pages/manage_payment_sources`, `hosted_pages/{id}` |
| Payment methods shown | Chosen by the app (`PAYMENT_METHODS`) | Decided by Chargebee from the site's gateway settings |
| Look and feel | App page with embedded fields | Chargebee page, branded via Chargebee site settings |
| Result | Callback in the browser, then attach payment source | Redirect back; server reads state from the API |

Removed here: the embedded component code, the mock Payment Component, payment intent endpoints and the webhook endpoint.

## Verification

- `npm run e2e` (server running in mock mode; set `BASE_URL`, needs Chrome, `CHROME_PATH` if not `/usr/local/bin/google-chrome`): sign-up with referral, redirect to the simulated hosted page, card decline then success, direct debit, Apple Pay, cancel, and thank-you assertions.
- `npm run verify:live-hosted-page` (server in live mode): creates a test customer and trial through the app, generates a hosted page and checks it is a `*.chargebee.com` URL, then exercises the return handler. No payment is made.
- `npm run walkthrough:live`: browser run to the real Chargebee page; it never enters card details.

## Chargebee site notes (observed on breathe-demo-test)

- The hosted page is generated fine and opens as the site-branded "Add a payment method" page (it lands on the customer portal's add payment method page, `/portal/v2/payment_methods/add`).
- It currently offers **card only** (test card list). To offer **Apple Pay** and **direct debit** the site needs those enabled in Chargebee (gateway with Apple Pay on and domain verified; direct debit gateway such as GoCardless/Stripe with direct debit shown to customers; Smart Routing). The app already sets `allow_direct_debit=true` on new customers. This repo does not change site configuration.
- `redirect_url` is accepted with any host on ports 80/443/8080/8443 at API level. What Chargebee does on the add-success screen with `redirect_url` has not been exercised, because no payment was made; the return handler works when visited directly and reports the hosted page as `created` with no payment source.

## Layout

```
app/       Next.js route handlers (API) and the minimal root layout
lib/       config, session cookie, live (official chargebee SDK) and mock billing back ends, catalog.json
public/    signup, setup-payment (redirect), thank-you, mock-hosted-page, css, js, assets
scripts/   e2e-demo.mjs, verify-live-hosted-page.js, live-walkthrough.mjs
```
