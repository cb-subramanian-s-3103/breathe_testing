import { getConfig } from '../../../../../../lib/config.js';
import { HttpError, handle, json, readJson, requireMock } from '../../../../../../lib/http.js';
import { getSession } from '../../../../../../lib/session.js';
import { MOCK_METHODS, billingFor } from '../../../../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const POST = handle(async (request, { params }) => {
  requireMock();
  const { id } = await params;
  const config = getConfig();
  const { method, declineCard } = await readJson(request);
  const base = MOCK_METHODS[method];
  if (!base) throw new HttpError(422, 'Unsupported payment method');
  if (method === 'card' && declineCard) throw new HttpError(402, 'Your card was declined. Please try a different card.');
  const sess = getSession(request);
  if (!sess || !billingFor(config, sess).mockHostedPage(id)) throw new HttpError(404, 'Hosted page not found');
  const { page } = billingFor(config, sess).mockCompleteHostedPage(id, base);
  return json(request, { redirect: `${page.redirect_url}?id=${page.id}&state=succeeded` }, { sess });
});
