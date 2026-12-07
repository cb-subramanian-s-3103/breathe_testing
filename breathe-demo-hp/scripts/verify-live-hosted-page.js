// Live API check against a running server in live mode (no payment, no card details).
// Submits the sign-up through the app, which asks Chargebee for a hosted checkout page (checkout_new_for_items, 14-day trial)
// and checks the URL is a Chargebee page. Nothing is created in Chargebee until a visitor completes that page.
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
    body: {
      firstName: 'Hosted', lastName: 'PageCheck', email: `hp.check+${Date.now()}@example.co.uk`, name: 'HP Check Ltd',
      numberOfEmployees: '20', itemPriceId: planId, contactNumber: '07700900123',
      referredBy: 'verify-script', terms: true,
    },
  });
  if (signup.status !== 201) throw new Error(`signup failed: ${JSON.stringify(signup.body)}`);
  const url = new URL(signup.body.url);
  if (!url.hostname.endsWith('.chargebee.com')) throw new Error(`unexpected hosted page host ${url.hostname}`);
  console.log(`checkout hosted page ${signup.body.hostedPageId.slice(0, 10)}... -> https://${url.hostname}${url.pathname.slice(0, 12)}... (expires ${new Date(signup.body.expiresAt * 1000).toISOString()})`);

  const back = await call('/account/payment/return');
  console.log(`return handler (visitor never paid) -> ${back.status} ${back.location}`);
  const ty = (await call('/api/thank-you')).body;
  if (ty.completed) throw new Error('expected an incomplete checkout');
  console.log(`thank-you data: completed=${ty.completed}, hosted page ${ty.hostedPage.type} is ${ty.hostedPage.state}`);
  console.log('LIVE HOSTED CHECKOUT CHECK PASSED');
})().catch((err) => { console.error(err.message); process.exit(1); });
