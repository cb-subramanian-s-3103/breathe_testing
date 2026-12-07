import { getConfig } from '../../../lib/config.js';
import { HttpError, handle, json, readJson } from '../../../lib/http.js';
import { guardCreate } from '../../../lib/guard.js';
import { getSession } from '../../../lib/session.js';
import { billingFor, latestCheckout, traced } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// Payment demo: a Chargebee "add a payment method" hosted page for the customer created by the visitor's most recent
// completed checkout. The customer is looked up on the server from the session's checkout page; the request body is
// never read for an id or email. The hosted page object goes back to the browser, where Chargebee.js opens it in an
// overlay (cbInstance.openCheckout). No redirect_url: nothing navigates away from the app.
export const POST = handle(async (request) => {
  await guardCreate(request, 'hosted-page');
  await readJson(request);
  const config = getConfig();
  const sess = getSession(request);
  const billing = billingFor(config, sess || {});
  const checkout = await latestCheckout(config, sess, billing);
  if (checkout.state !== 'ready') {
    throw new HttpError(409, 'Complete a trial checkout first: this demo needs the customer created by your most recent checkout.');
  }
  const page = await traced(config, sess, 'POST', '/hosted_pages/manage_payment_sources', () =>
    billing.createManagePaymentSourcesPage({ customerId: checkout.customerId }));
  return json(request, { hostedPage: page }, { status: 201, sess });
});
