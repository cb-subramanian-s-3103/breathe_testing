import { getConfig } from '../../../lib/config.js';
import { handle, json, readJson } from '../../../lib/http.js';
import { guardCreate } from '../../../lib/guard.js';
import { billingFor, requireOwnedSession, traced } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// The amount and customer come from the signed session, never from the browser, and the session must belong to the
// signed-in viewer. The viewer and rate-limit checks run before the body is read.
export const POST = handle(async (request) => {
  await guardCreate(request, 'payment-intent', { perViewer: 20 });
  await readJson(request);
  const config = getConfig();
  const sess = await requireOwnedSession(request);
  const billing = billingFor(config, sess);
  const amountMinor = sess.unitPriceMinor * sess.quantity;
  const intent = await traced(config, sess, 'POST', '/payment_intents', () =>
    billing.createPaymentIntent({ customerId: sess.customerId, amountMinor, currency: sess.plan.currency || config.currency }));
  sess.paymentIntentId = intent.id;
  return json(request, {
    id: intent.id,
    status: intent.status,
    amount: intent.amount,
    currency_code: intent.currency_code,
    gateway_account_id: intent.gateway_account_id,
    gateway: intent.gateway,
    payment_method_type: intent.payment_method_type,
    expires_at: intent.expires_at,
    customer_id: intent.customer_id,
    object: 'payment_intent',
  }, { status: 201, sess });
});
