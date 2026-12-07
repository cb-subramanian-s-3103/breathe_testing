import { getConfig } from '../../../../../../lib/config.js';
import { HttpError, handle, json, readJson, requireMock } from '../../../../../../lib/http.js';
import { getSession } from '../../../../../../lib/session.js';
import { billingFor } from '../../../../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const POST = handle(async (request, { params }) => {
  requireMock();
  await readJson(request);
  const { id } = await params;
  const config = getConfig();
  const sess = getSession(request);
  const page = sess && billingFor(config, sess).mockCancelHostedPage(id);
  if (!page) throw new HttpError(404, 'Hosted page not found');
  return json(request, { redirect: page.cancel_url || `${page.redirect_url}?id=${page.id}&state=cancelled` }, { sess });
});
