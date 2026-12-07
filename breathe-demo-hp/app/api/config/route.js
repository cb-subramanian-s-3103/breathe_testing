import { getConfig } from '../../../lib/config.js';
import { json, handle } from '../../../lib/http.js';
import { EMPLOYEE_BANDS } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const GET = handle(async (request) => {
  const config = getConfig();
  return json(request, {
    mode: config.mock ? 'mock' : 'live',
    site: config.site,
    currency: config.currency,
    trialDays: config.trialDays,
    employeeBands: EMPLOYEE_BANDS,
    catalog: config.catalog,
    defaultItemPriceId: config.defaultItemPriceId,
  });
});
