import { getConfig } from '../../../lib/config.js';
import { handle, json } from '../../../lib/http.js';
import { getSession } from '../../../lib/session.js';
import { billingFor, describePaymentSource, latestCheckout, traced } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// What the payment demo page shows: whether the visitor's most recent checkout finished and, if so, the customer
// Chargebee created, their subscription and any payment methods on file. Read-only; the session cookie is the only
// input.
export const GET = handle(async (request) => {
  const config = getConfig();
  const sess = getSession(request);
  if (!sess || !sess.checkoutPageId) return json(request, { state: 'none' });
  const billing = billingFor(config, sess);
  const checkout = await latestCheckout(config, sess, billing);
  if (checkout.state !== 'ready') {
    return json(request, { state: checkout.state, checkoutState: checkout.pageState || null, plan: sess.plan || null, trace: sess.trace }, { sess });
  }
  const [customer, subscription, sources] = await Promise.all([
    traced(config, sess, 'GET', `/customers/${checkout.customerId}`, () => billing.retrieveCustomer(checkout.customerId)),
    checkout.subscriptionId
      ? traced(config, sess, 'GET', `/subscriptions/${checkout.subscriptionId}`, () => billing.getSubscription(checkout.subscriptionId))
      : null,
    traced(config, sess, 'GET', `/payment_sources?customer_id[is]=${checkout.customerId}`, () => billing.listPaymentSources(checkout.customerId)),
  ]);
  return json(request, {
    state: 'ready',
    plan: sess.plan || null,
    customer: {
      email: customer.email || null,
      firstName: customer.first_name || null,
      lastName: customer.last_name || null,
      cardStatus: customer.card_status || null,
    },
    subscription: subscription && { status: subscription.status, trialEnd: subscription.trial_end || sess.trialEnd || null },
    paymentSources: sources.map(describePaymentSource),
    trace: sess.trace,
  }, { sess });
});
