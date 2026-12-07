import { getConfig } from '../../../../lib/config.js';
import { handle, redirect } from '../../../../lib/http.js';
import { getSession } from '../../../../lib/session.js';
import { billingFor, traced } from '../../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// Chargebee sends the browser back here. Nothing in the query string is trusted: the hosted page id comes from the
// signed session cookie, and the page's state, customer and subscription are read from the API.
export const GET = handle(async (request) => {
  const config = getConfig();
  const sess = getSession(request);
  if (!sess || !sess.hostedPageId) return redirect(request, '/en-gb/sign-up');
  const billing = billingFor(config, sess);
  let page = await traced(config, sess, 'GET', `/hosted_pages/${sess.hostedPageId}`, () => billing.retrieveHostedPage(sess.hostedPageId));
  const done = page.state === 'succeeded' || page.state === 'acknowledged';
  if (done && page.type === 'checkout_new') {
    const content = page.content || {};
    if (content.customer && content.subscription) {
      sess.customerId = content.customer.id;
      sess.subscriptionId = content.subscription.id;
    }
    if (page.state === 'succeeded') {
      const current = page;
      page = await traced(config, sess, 'POST', `/hosted_pages/${current.id}/acknowledge`, () => billing.acknowledgeHostedPage(current.id)).catch(() => current);
    }
  }
  const url = new URL(request.url);
  sess.returnQuery = { id: (url.searchParams.get('id') || '').slice(0, 80), state: (url.searchParams.get('state') || '').slice(0, 40) };
  return redirect(request, '/account/thank-you', sess);
});
