// Live API check against a running server in live mode (no payment, no card details).
// Submits the sign-up through the app, which asks Chargebee for a hosted checkout page (checkout_new_for_items, 14-day trial)
// checks the URL is a Chargebee page, and that the payment demo refuses to act before a checkout has been completed. Nothing is created in Chargebee until a visitor completes that page.
// Usage: BASE_URL=http://localhost:8080 node scripts/verify-live-hosted-page.js
const BASE = process.env.BASE_URL || 'http://localhost:8080';
let cookie = '';

async function call(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
    redirect: 'manual',
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return { status: res.status, body: await res.json().catch(() => null), location: res.headers.get('location') };
}

(async () => {
  const cfg = (await call('/api/config')).body;
  if (cfg.mode !== 'live') throw new Error(`Server is in ${cfg.mode} mode; start it with the Chargebee API key to run this check.`);
  const planId = cfg.defaultItemPriceId;
  const signup = await call('/api/signup', {
    method: 'POST',
    body: { itemPriceId: planId, terms: true },
  });
  if (signup.status !== 201) throw new Error(`signup failed: ${JSON.stringify(signup.body)}`);
  const url = new URL(signup.body.url);
  if (!url.hostname.endsWith('.chargebee.com')) throw new Error(`unexpected hosted page host ${url.hostname}`);
  console.log(`checkout hosted page -> https://${url.hostname}${url.pathname.slice(0, 12)}... (expires ${new Date(signup.body.expiresAt * 1000).toISOString()})`);

  const before = (await call('/api/payment-demo')).body;
  if (before.state !== 'pending') throw new Error(`expected a pending checkout, got ${before.state}`);
  console.log(`payment demo (visitor never paid): ${before.state}, checkout page is ${before.checkoutState}`);
  const refused = await call('/api/hosted-page', { method: 'POST', body: { customerId: 'cus_not_allowed' } });
  if (refused.status !== 409) throw new Error(`expected 409 without a completed checkout, got ${refused.status}`);
  console.log('payment page without a completed checkout -> 409 (a posted customer id is ignored)');
  console.log('LIVE HOSTED CHECKOUT CHECK PASSED');
})().catch((err) => { console.error(err.message); process.exit(1); });
