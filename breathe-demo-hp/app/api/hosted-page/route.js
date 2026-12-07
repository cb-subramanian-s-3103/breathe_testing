import { getConfig } from '../../../lib/config.js';
import { handle, json, readJson } from '../../../lib/http.js';
import { guardCreate } from '../../../lib/guard.js';
import { publicOrigin } from '../../../lib/session.js';
import { billingFor, requireSession, traced } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// The server asks Chargebee for a hosted page (the API key stays here) and hands the browser only the page URL.
// redirect_url is built from the request's own host, so it is the published HTTPS origin and never localhost.
export const POST = handle(async (request) => {
  await readJson(request);
  await guardCreate(request, 'hosted-page');
  const config = getConfig();
  const sess = requireSession(request);
  const billing = billingFor(config, sess);
  const redirectUrl = `${publicOrigin(request)}/account/payment/return`;
  const page = await traced(config, sess, 'POST', '/hosted_pages/manage_payment_sources', () =>
    billing.createManagePaymentSourcesPage({ customerId: sess.customerId, redirectUrl }));
  sess.hostedPageId = page.id;
  sess.hostedPageRedirectUrl = redirectUrl;
  return json(request, { id: page.id, url: page.url, expiresAt: page.expires_at, redirectUrl }, { status: 201, sess });
});
