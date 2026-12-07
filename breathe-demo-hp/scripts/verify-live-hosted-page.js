// Live API check against a running server in live mode (no payment, no card details).
// Creates a test customer + 14-day trial through the app, asks for a hosted page, and checks the URL is a Chargebee page.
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
      numberOfEmployees: '20', itemPriceId: planId, contactNumber: '07700900123', password: 'Breathe2026x',
      howHeard: 'Search Engine', referredBy: 'verify-script', terms: true,
    },
  });
  if (signup.status !== 201) throw new Error(`signup failed: ${JSON.stringify(signup.body)}`);
  console.log(`customer ${signup.body.customerId}, subscription ${signup.body.subscriptionId} (${signup.body.subscriptionStatus}), referral ${signup.body.referredBy}`);

  const hp = await call('/api/hosted-page', { method: 'POST' });
  if (hp.status !== 201) throw new Error(`hosted page failed: ${JSON.stringify(hp.body)}`);
  const url = new URL(hp.body.url);
  if (!url.hostname.endsWith('.chargebee.com')) throw new Error(`unexpected hosted page host ${url.hostname}`);
  console.log(`hosted page ${hp.body.id.slice(0, 10)}... -> https://${url.hostname}${url.pathname.slice(0, 12)}... (expires ${new Date(hp.body.expiresAt * 1000).toISOString()})`);
  console.log(`redirect_url sent to Chargebee: ${hp.body.redirectUrl}`);

  const back = await call('/account/payment/return');
  console.log(`return handler -> ${back.status} ${back.location}`);
  const ty = (await call('/api/thank-you')).body;
  console.log(`thank-you data: subscription ${ty.subscriptionStatus}, hosted page ${ty.hostedPage && ty.hostedPage.state}, payment source ${ty.paymentSource ? ty.paymentSource.type : 'none'}`);
  console.log('LIVE HOSTED PAGE CHECK PASSED');
})().catch((err) => { console.error(err.message); process.exit(1); });
