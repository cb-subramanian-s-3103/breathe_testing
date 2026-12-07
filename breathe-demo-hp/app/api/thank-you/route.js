import { getConfig } from '../../../lib/config.js';
import { handle, json } from '../../../lib/http.js';
import { billingFor, describePaymentSource, publicSummary, requireSession, traced } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const GET = handle(async (request) => {
  const config = getConfig();
  const sess = requireSession(request);
  const billing = billingFor(config, sess);
  const [subscription, customer, sources, page] = await Promise.all([
    traced(config, sess, 'GET', `/subscriptions/${sess.subscriptionId}`, () => billing.getSubscription(sess.subscriptionId)),
    traced(config, sess, 'GET', `/customers/${sess.customerId}`, () => billing.retrieveCustomer(sess.customerId)),
    traced(config, sess, 'GET', `/payment_sources?customer_id[is]=${sess.customerId}`, () => billing.listPaymentSources(sess.customerId)),
    sess.hostedPageId
      ? traced(config, sess, 'GET', `/hosted_pages/${sess.hostedPageId}`, () => billing.retrieveHostedPage(sess.hostedPageId))
      : Promise.resolve(null),
  ]);
  sess.subscriptionStatus = subscription.status;
  const primary = sources.find((ps) => ps.id === customer.primary_payment_source_id) || sources[0] || null;
  return json(request, {
    ...publicSummary(sess),
    subscriptionStatus: subscription.status,
    trialEnd: subscription.trial_end || sess.trialEnd,
    nextBillingAt: subscription.next_billing_at || null,
    cardStatus: customer.card_status || null,
    hostedPage: page && { id: page.id, type: page.type, state: page.state },
    returnedState: (sess.returnQuery && sess.returnQuery.state) || null,
    paymentSource: primary && describePaymentSource(primary),
    paymentSourceCount: sources.length,
    trace: sess.trace,
  }, { sess });
});
