# Demo HR software: Chargebee hosted page demo

A simulated demo with a neutral "Demo HR software" design. It is not affiliated with Breathe HR and does not copy its pages. The first page is a landing page that compares the plans side by side; the visitor picks one and is redirected to **Chargebee's full-page hosted checkout** to complete the trial sign-up. Every page carries an always-visible banner: simulated demo, no real payment (test Chargebee site, test cards only), do not enter real personal or card data. No password is collected.

| Step | URL | What happens |
| --- | --- | --- |
| 1. Landing page | `/` and `/en-gb/sign-up` | A feature comparison with one column per plan (six employee bands: price, employee range, included HR users, features, optional add-on prices), a radio per plan (Regular is pre-selected), a monthly/annual toggle, a terms confirmation and a **Start trial** button. Only the plan is asked for. No name, company, email, phone or referral code. The server creates a **checkout hosted page** carrying the chosen item price and `trial_end` (now + 14 days). Nothing is created in Chargebee yet; the browser is redirected to the page URL. |
| 2. Chargebee hosted checkout | `https://<site>.chargebee.com/...` | Full-page Chargebee checkout (collects email, optional names and a billing address; no card). On Subscribe, Chargebee creates the customer and the `in_trial` subscription. Mock mode serves a labelled, simulated page at `/mock-chargebee/pages/:id` that matches it. Cancel returns to `/en-gb/sign-up?checkout=cancelled` with a message and creates nothing. |
| 3. Return | `/account/payment/return` -> `/account/thank-you` | The server reads the hosted page (id from the signed session, not the query), acknowledges it, and the thank-you page shows the live subscription, the customer details Chargebee collected (email, names) and payment sources. |
| 4. Optional | "Add a payment method" on the thank-you page | Creates a `manage_payment_sources` hosted page, redirects to it, and returns to the thank-you page. |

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

- Sessions are a signed (HMAC-SHA256), deflated cookie `bhr_demo_session` holding the plan, hosted page and (after checkout) subscription ids, so any invocation can read it. Nothing is kept in memory between requests. The signing key is derived from `SESSION_SECRET` if set, else from the API key. Live mode refuses to run without an API key. Only in mock mode with neither, a random key is generated per server process (nothing is hard-coded), so mock sessions last as long as that process.
- Mock mode is stateless too: the simulated customer, subscription, hosted page and payment source live inside the same signed cookie.
- Pretty URLs (`/en-gb/sign-up`, `/account/thank-you`, `/mock-chargebee/pages/:id`) are rewrites to the static pages in `next.config.mjs`.
- No password is collected, and the pages use a neutral design with a banner on every page stating it is a simulated demo.
- Live mode refuses to run unless the Chargebee site name ends in `-test`.
- Responses carry a strict CSP, `X-Frame-Options: DENY`, `nosniff` and a same-origin referrer policy.
- In live mode, `POST /api/signup` and `POST /api/hosted-page` run the viewer and rate-limit checks before the request body is read; they need a verified viewer from the host (`cursor/identity.js`, private/team apps), refuse cross-site requests, and are rate limited per viewer (10 per 10 minutes) with an overall cap (100 per hour, per server instance). Mock mode needs no sign-in.
- The API key is read server-side only and never sent to the browser. Because it is full-access, publish the app as **private**.

## How it maps to Chargebee

1. `POST /api/signup` (body: plan item price id and the demo confirmation only) -> `GET /item_prices/{id}` -> `POST /hosted_pages/checkout_new_for_items` with `subscription_items`, `subscription[trial_end]`, `redirect_url=<origin>/account/payment/return` and `cancel_url=<origin>/en-gb/sign-up?checkout=cancelled`. No customer details and no `cf_referred_by` are sent. Only the returned `url` goes to the browser; the API key never leaves the server.
2. Chargebee creates the customer and the trial subscription when the visitor completes the checkout page.
3. `GET /account/payment/return` -> `GET /hosted_pages/{id}` (id from the signed session cookie) -> `POST /hosted_pages/{id}/acknowledge` -> customer and subscription ids are kept in the session -> redirect to the thank-you page.
4. `GET /api/thank-you` -> `GET /hosted_pages/{id}`, `GET /subscriptions/{id}`, `GET /customers/{id}`, `GET /payment_sources?customer_id[is]=...`.
5. Optional: `POST /api/hosted-page` -> `POST /hosted_pages/manage_payment_sources` with `customer[id]`, then the same return handler.

**Referral code (limitation):** the first screen no longer asks for it, and the hosted checkout takes no `meta_data`. Checked on `breathe-demo-test`: the live checkout page shows only Email, First/Last name (optional), Billing Address and a coupon code box, so there is no field that can store a referral code as `cf_referred_by` on the customer. Collecting it in the checkout would need that custom field to be enabled for Chargebee's hosted checkout in the site's settings, which this repo does not change. The thank-you page shows a Referral code row only if the customer already has `cf_referred_by` set. Company and phone are likewise no longer collected.

## Difference from the components version

| | Components demo | This demo (hosted pages) |
| --- | --- | --- |
| Payment UI | Chargebee.js Payment Components embedded in a page | Chargebee's hosted page, full-page redirect |
| Browser needs | Publishable key + Chargebee.js | Nothing from Chargebee, only a redirect URL |
| Server calls | `payment_intents`, `payment_sources/create_using_payment_intent` | `hosted_pages/checkout_new_for_items`, `hosted_pages/manage_payment_sources`, `hosted_pages/{id}`, acknowledge |
| Payment methods shown | Chosen by the app (`PAYMENT_METHODS`) | Decided by Chargebee from the site's gateway settings |
| Look and feel | App page with embedded fields | Chargebee page, branded via Chargebee site settings |
| Result | Callback in the browser, then attach payment source | Redirect back; server reads state from the API |

The landing page content (plans, features, add-on prices, featured plan) comes from `lib/catalog.json`, derived from the supplied Chargebee onboarding catalog. Annual prices are the catalog's discounted annual totals; add-ons exist only as monthly prices and are shown for information, not sold in this checkout. The page is responsive: six columns on wide screens, then three, two and one, with a sticky bar holding the selection, terms and Start trial button.

Removed here: the embedded component code, the mock Payment Component, payment intent endpoints and the webhook endpoint.

## Verification

- `npm run e2e` (server running in mock mode; set `BASE_URL`, needs Chrome, `CHROME_PATH` if not `/usr/local/bin/google-chrome`): landing page (asserts six plan columns, one radio each with one pre-selected, prices, features, add-on prices, the monthly/annual toggle, and that the removed fields are gone), redirect to the simulated checkout, subscribe with email and names, thank-you (`in_trial`, acknowledged, shows the email and name collected, no payment method), then add a card (decline then success), direct debit and Apple Pay from the optional button, a trial left without a card, and cancel at checkout.
- `npm run verify:live-hosted-page` (server in live mode): submits the sign-up and checks the checkout URL is a `*.chargebee.com` page. Nothing is created in Chargebee until a visitor completes that page.
- `npm run walkthrough:live`: browser run through the real Chargebee checkout. It completes the no-card trial (email and billing address only), so it creates a customer and trial on the test site; it never opens the add-payment-method page or enters card details.

## Chargebee site notes (observed on breathe-demo-test)

- The manage-payment-sources page opens as the site-branded "Add a payment method" page (customer portal, `/portal/v2/payment_methods/add`).
- It currently offers **card only** (test card list). To offer **Apple Pay** and **direct debit** the site needs those enabled in Chargebee (gateway with Apple Pay on and domain verified; direct debit gateway such as GoCardless/Stripe with direct debit shown to customers; Smart Routing). The app already sets `allow_direct_debit=true` on new customers. This repo does not change site configuration.
- `redirect_url` and `cancel_url` are accepted with any host on ports 80/443/8080/8443 at API level.

## Layout

```
app/       Next.js route handlers (API) and the minimal root layout
lib/       config, session cookie, live (official chargebee SDK) and mock billing back ends, catalog.json
public/    signup, setup-payment (redirect), thank-you, mock-hosted-page, css, js, assets
scripts/   e2e-demo.mjs, verify-live-hosted-page.js, live-walkthrough.mjs
```
