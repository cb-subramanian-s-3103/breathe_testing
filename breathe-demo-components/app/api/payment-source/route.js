import { getConfig } from '../../../lib/config.js';
import { HttpError, handle, json, readJson } from '../../../lib/http.js';
import { guardCreate } from '../../../lib/guard.js';
import { billingFor, describePaymentSource, publicSummary, requireOwnedSession, traced } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// Attaches the authorised payment intent to the session's customer. Only the intent this session created is accepted.
export const POST = handle(async (request) => {
  await guardCreate(request, 'payment-source');
  const config = getConfig();
  const sess = await requireOwnedSession(request);
  const { paymentIntentId } = await readJson(request);
  if (typeof paymentIntentId !== 'string' || !paymentIntentId || paymentIntentId !== sess.paymentIntentId) {
    throw new HttpError(409, 'That payment form has expired. Please reload the page.');
  }
  const billing = billingFor(config, sess);
  const { paymentSource } = await traced(config, sess, 'POST', '/payment_sources/create_using_payment_intent', () =>
    billing.attachPaymentIntent(sess.customerId, paymentIntentId));
  const subscription = await traced(config, sess, 'GET', `/subscriptions/${sess.subscriptionId}`, () => billing.getSubscription(sess.subscriptionId));
  sess.subscriptionStatus = subscription.status;
  sess.paymentIntentId = null;
  sess.paymentSource = describePaymentSource(paymentSource);
  return json(request, { ...publicSummary(sess), trace: sess.trace }, { sess });
});
