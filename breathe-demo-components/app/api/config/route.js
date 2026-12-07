import { getConfig } from '../../../lib/config.js';
import { json, handle } from '../../../lib/http.js';
import { EMPLOYEE_BANDS, MOCK_METHODS } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const GET = handle(async (request) => {
  const config = getConfig();
  return json(request, {
    mode: config.mock ? 'mock' : 'live',
    site: config.site,
    publishableKey: config.mock ? null : config.publishableKey,
    paymentMethods: config.mock ? config.paymentMethods.filter((m) => MOCK_METHODS.includes(m)) : config.paymentMethods,
    currency: config.currency,
    trialDays: config.trialDays,
    employeeBands: EMPLOYEE_BANDS,
    catalog: config.catalog,
    defaultItemPriceId: config.defaultItemPriceId,
  });
});
