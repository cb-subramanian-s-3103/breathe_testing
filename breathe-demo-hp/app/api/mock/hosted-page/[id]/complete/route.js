import { getConfig } from '../../../../../../lib/config.js';
import { HttpError, handle, json, readJson, requireMock } from '../../../../../../lib/http.js';
import { getSession } from '../../../../../../lib/session.js';
import { EMAIL_RE, MOCK_METHODS, billingFor } from '../../../../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const POST = handle(async (request, { params }) => {
  requireMock();
  const { id } = await params;
  const config = getConfig();
  const { method, declineCard, customer } = await readJson(request);
  const sess = getSession(request);
  const billing = sess && billingFor(config, sess);
  const existing = billing && billing.mockHostedPage(id);
  if (!existing) throw new HttpError(404, 'Hosted page not found');
  const base = existing.type === 'checkout_new' ? null : MOCK_METHODS[method];
  if (existing.type !== 'checkout_new' && !base) throw new HttpError(422, 'Unsupported payment method');
  if (method === 'card' && declineCard) throw new HttpError(402, 'Your card was declined. Please try a different card.');
  let details = {};
  if (existing.type === 'checkout_new') {
    const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    details = { email: str(customer && customer.email, 200), firstName: str(customer && customer.firstName, 100), lastName: str(customer && customer.lastName, 100) };
    if (!EMAIL_RE.test(details.email)) throw new HttpError(422, 'Please enter a valid email address.');
  }
  const page = billing.mockCompleteHostedPage(id, base, details);
  return json(request, { redirect: `${page.redirect_url}?id=${page.id}&state=succeeded` }, { sess });
});
