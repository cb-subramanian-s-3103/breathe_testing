# Demo HR software: Chargebee hosted page demo

A simulated demo with a neutral "Demo HR software" design. It is not affiliated with Breathe HR and does not copy its pages. The first page is a landing page that compares the plans side by side; the visitor picks one and is redirected to **Chargebee's full-page hosted checkout** to complete the trial sign-up, and stays on Chargebee's own confirmation page afterwards (no `redirect_url`, nothing sends them back). The card, Apple Pay and direct debit demo is a separate page, `/payment-demo`, linked from the landing page nav. Every page carries an always-visible banner: simulated demo, no real payment (test Chargebee site, test cards only), do not enter real personal or card data. No password is collected.

| Step | URL | What happens |
| --- | --- | --- |
| 1. Landing page | `/` and `/en-gb/sign-up` | A feature comparison with one column per plan (six employee bands: price, employee range, included HR users, features, optional add-on prices), a radio per plan (Regular is pre-selected), a monthly/annual toggle, a terms confirmation and a **Start trial** button. Only the plan is asked for. No name, company, email or phone. The server creates a **checkout hosted page** carrying the chosen item price and `trial_end` (now + 14 days). Nothing is created in Chargebee yet; the browser is redirected to the page URL. The nav links to the payment demo. |
| 2. Chargebee hosted checkout | `https://<site>.chargebee.com/...` | Full-page Chargebee checkout (collects email, optional names and a billing address; no card). On Subscribe, Chargebee creates the customer and the `in_trial` subscription. Mock mode serves a labelled, simulated page at `/mock-chargebee/pages/:id` that matches it. Cancel returns to `/en-gb/sign-up?checkout=cancelled` with a message and creates nothing. |
| 3. Confirmation | Chargebee's own confirmation page | The checkout hosted page has no `redirect_url`, so the visitor stays on Chargebee's "Thank you for your order" page. There is no return handler or thank-you page in the app. |
| 4. Payment demo | `/payment-demo` | Needs an existing customer: the one created by the visitor's **most recent checkout**. The server looks up the checkout hosted page id kept in the signed session cookie and reads it from Chargebee; once it shows `succeeded` (it is then acknowledged), the customer comes from the page content. There is no customer id or email input, and the id/email in a request are never used. If no trial checkout was completed, the page says so (and, for a cancelled, expired or unfinished one, says that and offers to check again). The button creates a `manage_payment_sources` hosted page for that customer and redirects to it, again without a `redirect_url`, so the visitor stays on Chargebee. The page lists the customer, subscription and payment methods on file; reload it after adding one to see it. |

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

**Port:** local dev uses `8080`. No `redirect_url` is sent to Chargebee. The only app URL Chargebee is given is the checkout's `cancel_url` (`https://<request host>/en-gb/sign-up?checkout=cancelled`, taken from the request's `X-Forwarded-Host`/`Host`, never localhost; `PUBLIC_BASE_URL` overrides it if ever needed). It is kept because it is only followed when the visitor presses Cancel on the checkout, it carries no data, and it leads to the app's own landing page; it does not affect the confirmation page.

## Hosting notes (stateless)

- Sessions are a signed (HMAC-SHA256), deflated cookie `bhr_demo_session` holding the plan and the id of the most recent checkout hosted page (the customer is always looked up from Chargebee), so any invocation can read it. Nothing is kept in memory between requests. The signing key is derived from `SESSION_SECRET` if set, else from the API key. Live mode refuses to run without an API key. Only in mock mode with neither, a random key is generated per server process (nothing is hard-coded), so mock sessions last as long as that process.
- Mock mode is stateless too: the simulated customer, subscription, hosted page and payment source live inside the same signed cookie.
- Pretty URLs (`/en-gb/sign-up`, `/payment-demo`, `/mock-chargebee/pages/:id`) are rewrites to the static pages in `next.config.mjs`.
- No password is collected, and the pages use a neutral design with a banner on every page stating it is a simulated demo.
- Live mode refuses to run unless the Chargebee site name ends in `-test`.
- Responses carry a strict CSP, `X-Frame-Options: DENY`, `nosniff` and a same-origin referrer policy.
- In live mode, `POST /api/signup` and `POST /api/hosted-page` (the payment demo button) run the viewer and rate-limit checks before the request body is read; they need a verified viewer from the host (`cursor/identity.js`, private/team apps), refuse cross-site requests, and are rate limited per viewer (10 per 10 minutes) with an overall cap (100 per hour, per server instance). Mock mode needs no sign-in.
- The API key is read server-side only and never sent to the browser. Because it is full-access, publish the app as **private**.

## How it maps to Chargebee

1. `POST /api/signup` (body: plan item price id and the demo confirmation only) -> `GET /item_prices/{id}` -> `POST /hosted_pages/checkout_new_for_items` with `subscription_items`, `subscription[trial_end]` and `cancel_url=<origin>/en-gb/sign-up?checkout=cancelled`. No `redirect_url`, no customer details. Only the returned `url` goes to the browser; the API key never leaves the server. The checkout page id is kept in the session cookie.
2. Chargebee creates the customer and the trial subscription when the visitor completes the checkout page, and shows its own confirmation page.
3. `GET /api/payment-demo` -> `GET /hosted_pages/{id}` (id from the signed session cookie) -> if `succeeded`, `POST /hosted_pages/{id}/acknowledge`; the customer id comes from the page content -> `GET /customers/{id}`, `GET /subscriptions/{id}`, `GET /payment_sources?customer_id[is]=...`.
4. `POST /api/hosted-page` (empty body) -> the same server-side lookup -> `POST /hosted_pages/manage_payment_sources` with `customer[id]` only (no `redirect_url`). Refused with 409 if the latest checkout is not complete.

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

- `npm run e2e` (server running in mock mode; set `BASE_URL`, needs Chrome, `CHROME_PATH` if not `/usr/local/bin/google-chrome`): landing page (asserts six plan columns, one radio each with one pre-selected, prices, features, add-on prices, the monthly/annual toggle, and that the removed fields are gone), the payment demo before any checkout (clear message, no id/email input, a POST with a customer id is refused), redirect to the simulated checkout, subscribe with email and names and stay on the simulated confirmation page (no redirect back), then the payment demo via the landing page nav (`in_trial`, shows the email and name collected, no payment method), then add a card (decline then success), direct debit and Apple Pay from its button, staying on the confirmation page and seeing the method on the payment demo page, a trial left without a card, and cancel at checkout (the payment demo then reports an unfinished checkout).
- `npm run verify:live-hosted-page` (server in live mode): submits the sign-up, checks the checkout URL is a `*.chargebee.com` page, and checks the payment demo reports the checkout as pending and refuses to create a payment page. Nothing is created in Chargebee until a visitor completes that page.
- `npm run walkthrough:live`: browser run through the real Chargebee checkout. It completes the no-card trial (names, email and billing address only), so it creates a customer and trial on the test site, checks it stays on Chargebee's confirmation page, opens `/payment-demo` and follows its button to Chargebee's add-payment-method page, where it stops: it never enters card details.

## Chargebee site notes (observed on breathe-demo-test)

- The manage-payment-sources page opens as the site-branded "Add a payment method" page (customer portal, `/portal/v2/payment_methods/add`).
- It currently offers **card only** (test card list). To offer **Apple Pay** and **direct debit** the site needs those enabled in Chargebee (gateway with Apple Pay on and domain verified; direct debit gateway such as GoCardless/Stripe with direct debit shown to customers; Smart Routing). The app already sets `allow_direct_debit=true` on new customers. This repo does not change site configuration.
- Checkout and manage-payment-sources hosted pages are created fine without a `redirect_url`; Chargebee then shows its own confirmation page after checkout ("Thank you for your order" with the trial end date and cart). `cancel_url` is accepted with any host at API level.
- The checkout's Account Details section currently shows an optional "referred by" field (a custom field enabled on the site). The app neither sends nor reads it.

## Layout

```
app/       Next.js route handlers (API) and the minimal root layout
lib/       config, session cookie, live (official chargebee SDK) and mock billing back ends, catalog.json
public/    signup (landing page), payment-demo, mock-hosted-page, css, js, assets
scripts/   e2e-demo.mjs, verify-live-hosted-page.js, live-walkthrough.mjs
```
