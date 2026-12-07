---
cursor:
  subagentId: "bc-4a108bad-35e0-5070-9030-c4a9fd1342dd"
---

# Breathe HR x Chargebee demo: notes

Project: `/agent/breathe-chargebee-demo` (git branch `cursor/breathe-chargebee-demo-42dd`). Run: `npm install && npm start`, open `http://localhost:3000/en-gb/sign-up`.

## What works today (verified in a real browser, mock mode)

- Sign-up page replica with the real form's fields, validation messages, colours and copy; submit goes to the backend, never the browser, for Chargebee calls.
- Backend creates customer then trial subscription (`in_trial`, `trial_end` = now + 14 days, quantity = employee band). Customer/subscription ids are held in a server-side session and carried to the purchase page.
- Purchase page with Chargebee Payment Component slot: card (incl. declined and 3-D Secure paths in the mock), Apple Pay, direct debit (Bacs for GBP, SEPA for EUR). On success the backend attaches the authorised payment intent to the customer as the primary payment source.
- Mock mode (yellow banner) runs the whole flow with no credentials. Evidence: `e2e` run passes for card, direct debit and Apple Pay; video + screenshots below.
- Live-mode code path (official `chargebee` Node SDK) is checked offline against a local fake API (`npm run verify:live-requests`): request shapes match the Chargebee API docs. It has **not** been run against the real site because no keys exist yet.

## Current status of credentials

- Publishable key: provided as Project secret `BreatheDemo_CHARGEBEE_PUBLISHABLE_KEY`, but not visible in the VM environment (checked the shell, a login shell and the parent process; values never printed).
- API key: not provided. The demo therefore runs in mock mode.
- Item price id: not provided.

Set the API key first; the app then goes live, and it needs the publishable key and item price id too.

## Chargebee site `breathe-demo-test`

Public probing only, no login attempted:

- `https://breathe-demo-test.chargebee.com/` redirects to the Chargebee admin login.
- `/portal/v2/login` (customer portal) exists; it shows a login form only, no plan list.
- `/api/v2/...` returns 401 without a key.
- No hosted checkout or plan information is publicly visible, so **which plans exist is unknown**. Nothing is assumed: the item price id is an env var, and mock mode uses a clearly fake "Breathe HR (demo plan)".

## What you need to provide / configure in Chargebee

| # | Value or setting | Where | Env var |
| --- | --- | --- | --- |
| 1 | API key (full access, or a custom key allowing customers, subscriptions, payment intents, payment sources, item prices read). Setting it switches the demo to live mode | Settings > Configure Chargebee > API Keys and Webhooks | `CHARGEBEE_API_KEY` or `BreatheDemo_CHARGEBEE_API_KEY` |
| 2 | Publishable key (for Chargebee.js). Provided as the Project secret `BreatheDemo_CHARGEBEE_PUBLISHABLE_KEY`; not visible in the VM environment yet | same page, type Publishable | `BreatheDemo_CHARGEBEE_PUBLISHABLE_KEY` or `CHARGEBEE_PUBLISHABLE_KEY` |
| 3 | Item price id of the Breathe plan, GBP (and its type: per-employee quantity or flat). Not provided yet | Product Catalog 2.0 | `BreatheDemo_CHARGEBEE_ITEM_PRICE_ID` or `CHARGEBEE_ITEM_PRICE_ID`, `PER_EMPLOYEE_PRICING` |
| 4 | A card gateway enabled for GBP with Smart Routing, 3-D Secure on if wanted | Settings > Payment Gateways | none (or `CHARGEBEE_GATEWAY_ACCOUNT_ID` to pin) |
| 5 | Direct debit: a gateway that supports Bacs (GoCardless, Stripe, Adyen or Mollie per Chargebee docs), direct debit enabled, "Display Direct Debit as payment method" set to all customers (or per customer; the app sets `allow_direct_debit=true`), Smart Routing sending GBP direct debit to that gateway | Settings > Payment Gateways / Direct Debit | `PAYMENT_METHODS` includes `direct_debit` |
| 6 | Apple Pay on exactly one gateway (Chargebee supports Stripe, Adyen, Checkout.com, Braintree, Worldpay) | gateway settings, Apple Pay toggle | `PAYMENT_METHODS` includes `apple_pay` |
| 7 | Trial behaviour: confirm the site allows a subscription in trial without a payment method; confirm the "end of trial" action (activate or cancel) | Settings > Configure Chargebee > Subscriptions / Trial | none |
| 8 | Optional webhook: `payment_intent_updated`, basic-auth credentials | API Keys and Webhooks | `CHARGEBEE_WEBHOOK_USERNAME` / `_PASSWORD` |

Apple Pay specifics (not testable locally):

- Needs an HTTPS, publicly reachable domain (use a tunnel such as ngrok or Cloudflare Tunnel for a demo), opened in Safari or an Apple device with a wallet card.
- Stripe: enabling the Apple Pay toggle in Chargebee registers the site domain; the demo's own domain (and the Chargebee iframe domain if different) must also be registered as a payment method domain in Stripe.
- Adyen: domain review is manual for sandbox; Apple Pay must be in Auth and Capture mode, with both the generic and scheme Apple Pay methods enabled.
- Only one gateway may have Apple Pay active at a time.

Direct debit specifics: Chargebee picks the scheme by currency (GBP gives Bacs, EUR gives SEPA), so Smart Routing must map the currency to the direct debit gateway. The payment intent amount affects which methods are eligible; default is price x quantity (override with `PAYMENT_INTENT_AMOUNT_MINOR`). If the item price is tiered/volume priced, set that override because the code only reads a flat `price`.

## Decisions and caveats

- Password is collected to match Breathe's form but is never sent to Chargebee or stored; account creation is Breathe's concern.
- Extra sign-up answers (employee band, how heard) go in customer `meta_data`, so no custom fields need configuring. Phone and company map to Chargebee fields.
- Sessions are in memory; restarting the server drops the sign-up in progress. Fine for a demo.
- `hr.breathehr.com/account/setup_payment` requires login, so that page is an approximation in Breathe's app style (header, trial bar, plan summary), not a pixel copy. Screenshots of the real page would let us match it.
- The Chargebee payment button component is replaced by our own "Save payment method" button (the docs allow this; `validate()` then `confirm()`). Wallet methods render their own button, so ours hides for Apple Pay / Google Pay.
- Production hardening to mention to Breathe: create the payment source from the `payment_intent_updated` webhook rather than the browser callback; add CSRF/rate limiting; persist sessions.
- Chargebee docs used: Payment Components quickstart and API ref, Create a payment intent, Create using payment intent, Create subscription for items, Direct debit with Chargebee.js, Apple Pay via Stripe / Adyen.

## Evidence

- Video (mock mode, card declined then success, direct debit, Apple Pay): `/cursor/stores/self/media/breathe-hr-demo/signup-to-payment-mock-mode.webm`
- Screenshots: `/cursor/stores/self/media/breathe-hr-demo/*.png`; reference captures of the real pages in the repo under `docs/reference/`.
