import catalog from './catalog.json';

const env = (name, fallback = '') => {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
};
const pick = (...names) => {
  for (const name of names) {
    const v = env(name);
    if (v) return v;
  }
  return '';
};
const bool = (name, fallback) => {
  const v = env(name, '').toLowerCase();
  if (v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v);
};

// Secret names: the upper-case hosted names first, then the older BreatheDemo_ / plain CHARGEBEE_ names.
const API_KEY_NAMES = ['BREATHE_DEMO_FULL_KEY', 'BREATHEDEMO_CHARGEBEE_API_KEY', 'BreatheDemo_CHARGEBEE_API_KEY', 'CHARGEBEE_API_KEY'];

export function getConfig() {
  const apiKey = pick(...API_KEY_NAMES);
  const mockSetting = env('MOCK_MODE', 'auto').toLowerCase();
  let mock;
  if (mockSetting === 'true' || mockSetting === '1') mock = true;
  else if (mockSetting === 'false' || mockSetting === '0') mock = false;
  else mock = !apiKey;
  if (!mock && !apiKey) {
    throw new Error(`Live mode needs an API key in one of: ${API_KEY_NAMES.join(', ')}`);
  }
  const site = env('CHARGEBEE_SITE', 'breathe-demo-test');
  // Demo-only guard: live calls are only ever made against a Chargebee test site (their subdomains end in "-test").
  if (!mock && !/-test$/.test(site)) {
    throw new Error('Live mode is limited to Chargebee test sites (site name ending in "-test").');
  }

  const defaultItemPriceId =
    pick('BREATHEDEMO_CHARGEBEE_ITEM_PRICE_ID', 'BreatheDemo_CHARGEBEE_ITEM_PRICE_ID', 'CHARGEBEE_ITEM_PRICE_ID') ||
    'breathe-regular-monthly-gbp';
  const catalogEntries = catalog.plans.flatMap((plan) =>
    Object.entries(plan.prices).map(([periodUnit, price]) => ({
      planId: plan.id, planName: plan.name, periodUnit, itemPriceId: price.itemPriceId, priceMinor: price.priceMinor,
    })));

  return {
    mock,
    site,
    apiKey,
    // Kept for parity with the components demo; hosted pages never need it in the browser.
    publishableKey: pick('BREATHEDEMO_CHARGEBEE_PUBLISHABLE_KEY', 'BreatheDemo_CHARGEBEE_PUBLISHABLE_KEY', 'CHARGEBEE_PUBLISHABLE_KEY'),
    sessionSecret: env('SESSION_SECRET'),
    publicBaseUrl: env('PUBLIC_BASE_URL').replace(/\/+$/, ''),
    defaultItemPriceId: catalogEntries.some((e) => e.itemPriceId === defaultItemPriceId)
      ? defaultItemPriceId
      : 'breathe-regular-monthly-gbp',
    currency: catalog.currency,
    trialDays: Number(env('TRIAL_DAYS', '14')),
    allowDirectDebit: bool('CHARGEBEE_ALLOW_DIRECT_DEBIT', true),
    catalog,
    catalogEntries,
  };
}
