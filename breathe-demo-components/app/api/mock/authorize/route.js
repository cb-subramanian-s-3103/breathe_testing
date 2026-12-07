import { getConfig } from '../../../../lib/config.js';
import { HttpError, handle, json, readJson, requireMock } from '../../../../lib/http.js';
import { guardCreate } from '../../../../lib/guard.js';
import { MOCK_METHODS, billingFor, requireOwnedSession } from '../../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// Mock mode only: stands in for Chargebee.js authorising the payment intent. Only brand, last4 and expiry arrive here.
export const POST = handle(async (request) => {
  requireMock();
  await guardCreate(request, 'mock-authorize');
  const config = getConfig();
  const sess = await requireOwnedSession(request);
  const { paymentIntentId, method } = await readJson(request);
  if (!method || !MOCK_METHODS.includes(method.type)) throw new HttpError(422, 'Unsupported payment method');
  if (!paymentIntentId || paymentIntentId !== sess.paymentIntentId) throw new HttpError(409, 'That payment form has expired. Please reload the page.');
  const clean = {
    type: method.type,
    brand: String(method.brand || '').replace(/[^a-z_]/gi, '').slice(0, 20),
    last4: String(method.last4 || '').replace(/\D/g, '').slice(-4),
    expiryMonth: Number(method.expiryMonth) || undefined,
    expiryYear: Number(method.expiryYear) || undefined,
    scheme: method.scheme === 'sepa' ? 'sepa' : 'bacs',
  };
  const intent = billingFor(config, sess).authorizeMockIntent(paymentIntentId, clean);
  sess.trace = [...(sess.trace || []), { at: new Date().toISOString(), method: 'POST', endpoint: `/payment_intents/${intent.id} (authorised by Chargebee.js)`, mock: true, status: 'ok' }];
  return json(request, { id: intent.id, status: intent.status, object: 'payment_intent' }, { sess });
});
