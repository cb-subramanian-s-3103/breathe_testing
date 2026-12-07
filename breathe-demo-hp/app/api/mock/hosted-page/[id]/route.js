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
  const entry = page.pending && config.catalogEntries.find((e) => e.itemPriceId === page.pending.itemPriceId);
  return json(request, {
    id: page.id, state: page.state, type: page.type, currency: config.currency, expiresAt: page.expires_at,
    summary: entry && {
      plan: `${entry.planName} (${entry.periodUnit === 'year' ? 'annual' : 'monthly'})`,
      priceMinor: entry.priceMinor, periodUnit: entry.periodUnit, trialEnd: page.pending.trialEnd,
      email: page.pending.customer.email, name: `${page.pending.customer.firstName} ${page.pending.customer.lastName}`,
      company: page.pending.customer.company,
    },
  });
});
