import { getConfig } from '../../../../../lib/config.js';
import { HttpError, handle, json, requireMock } from '../../../../../lib/http.js';
import { getSession } from '../../../../../lib/session.js';
import { billingFor } from '../../../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const GET = handle(async (request, { params }) => {
  requireMock();
  const { id } = await params;
  const config = getConfig();
  const sess = getSession(request);
  const page = sess && billingFor(config, sess).mockHostedPage(id);
  if (!page) throw new HttpError(404, 'Hosted page not found');
  return json(request, { id: page.id, state: page.state, type: page.type, redirectUrl: page.redirect_url, currency: config.currency, expiresAt: page.expires_at });
});
