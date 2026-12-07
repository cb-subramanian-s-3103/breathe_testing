import { getConfig } from '../../../../lib/config.js';
import { handle, redirect } from '../../../../lib/http.js';
import { getSession } from '../../../../lib/session.js';
import { billingFor, traced } from '../../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// Chargebee sends the browser back here. Nothing in the query string is trusted: the page state and the customer's
// payment sources are re-read from the API, using the hosted page id kept in the signed session cookie.
export const GET = handle(async (request) => {
  const config = getConfig();
  const sess = getSession(request);
  if (!sess || !sess.customerId || !sess.hostedPageId) return redirect(request, '/en-gb/sign-up');
  const billing = billingFor(config, sess);
  const page = await traced(config, sess, 'GET', `/hosted_pages/${sess.hostedPageId}`, () => billing.retrieveHostedPage(sess.hostedPageId));
  sess.hostedPageState = page.state;
  const url = new URL(request.url);
  sess.returnQuery = { id: (url.searchParams.get('id') || '').slice(0, 80), state: (url.searchParams.get('state') || '').slice(0, 40) };
  return redirect(request, '/account/thank-you', sess);
});
