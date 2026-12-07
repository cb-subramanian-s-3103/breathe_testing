import crypto from 'node:crypto';

const rid = (prefix) => `${prefix}_mock_${crypto.randomBytes(7).toString('hex')}`;
const now = () => Math.floor(Date.now() / 1000);
const notFound = (what) => Object.assign(new Error(`${what} not found`), { api_error_code: 'resource_not_found' });

// Chargebee-shaped stand-in used when no credentials are configured. It keeps no state of its own: every object
// lives in `store`, which the caller keeps inside the signed session cookie, so it survives separate invocations.
export default function createMockBilling(config, store) {
  store.customers ||= {};
  store.subscriptions ||= {};
  store.pages ||= {};
  store.sources ||= {};

  return {
    async getPlan(itemPriceId) {
      const entry = config.catalogEntries.find((e) => e.itemPriceId === itemPriceId);
      if (!entry) throw notFound('Item price');
      return {
        id: entry.itemPriceId,
        name: `${entry.planName} (${entry.periodUnit === 'year' ? 'annual' : 'monthly'})`,
        currency: config.currency,
        unitPriceMinor: entry.priceMinor,
        periodUnit: entry.periodUnit,
        period: 1,
      };
    },

    async createCustomer(input) {
      const customer = {
        id: rid('cus'),
        first_name: input.firstName,
        last_name: input.lastName,
        email: input.email,
        company: input.company,
        phone: input.phone,
        auto_collection: 'on',
        allow_direct_debit: config.allowDirectDebit,
        meta_data: input.metaData,
        ...(input.referredBy ? { cf_referred_by: input.referredBy } : {}),
        card_status: 'no_card',
        created_at: now(),
        object: 'customer',
      };
      store.customers[customer.id] = customer;
      return customer;
    },

    async createTrialSubscription(customerId, { itemPriceId, quantity, trialEnd }) {
      if (!store.customers[customerId]) throw notFound('Customer');
      const subscription = {
        id: rid('sub'),
        customer_id: customerId,
        status: 'in_trial',
        trial_start: now(),
        trial_end: trialEnd,
        next_billing_at: trialEnd,
        auto_collection: 'on',
        subscription_items: [{
          item_price_id: itemPriceId, item_type: 'plan', quantity,
          unit_price: config.catalogEntries.find((e) => e.itemPriceId === itemPriceId).priceMinor,
        }],
        currency_code: config.currency,
        object: 'subscription',
      };
      store.subscriptions[subscription.id] = subscription;
      return subscription;
    },

    async getSubscription(subscriptionId) {
      const sub = store.subscriptions[subscriptionId];
      if (!sub) throw notFound('Subscription');
      return sub;
    },

    async retrieveCustomer(customerId) {
      const customer = store.customers[customerId];
      if (!customer) throw notFound('Customer');
      return customer;
    },

    async createManagePaymentSourcesPage({ customerId, redirectUrl }) {
      if (!store.customers[customerId]) throw notFound('Customer');
      const page = {
        id: rid('hp'),
        type: 'manage_payment_sources',
        url: null,
        state: 'created',
        customer_id: customerId,
        redirect_url: redirectUrl,
        created_at: now(),
        expires_at: now() + 3600,
        object: 'hosted_page',
      };
      page.url = `/mock-chargebee/pages/${page.id}`;
      store.pages[page.id] = page;
      return page;
    },

    async retrieveHostedPage(hostedPageId) {
      const page = store.pages[hostedPageId];
      if (!page) throw notFound('Hosted page');
      return page;
    },

    async listPaymentSources(customerId) {
      return Object.values(store.sources).filter((ps) => ps.customer_id === customerId);
    },

    mockHostedPage(hostedPageId) {
      return store.pages[hostedPageId] || null;
    },

    mockCompleteHostedPage(hostedPageId, method) {
      const page = store.pages[hostedPageId];
      if (!page) throw notFound('Hosted page');
      if (page.state === 'succeeded') return { page, paymentSource: store.sources[page.payment_source_id] };
      const paymentSource = {
        id: rid('pm'),
        customer_id: page.customer_id,
        type: method.type,
        status: 'valid',
        gateway: 'mock',
        object: 'payment_source',
        ...(method.type === 'card' ? { card: { brand: method.brand, last4: method.last4, expiry_month: method.expiryMonth, expiry_year: method.expiryYear } } : {}),
        ...(method.type === 'direct_debit' ? { bank_account: { last4: method.last4, bank_name: method.scheme === 'sepa' ? 'SEPA mandate' : 'Bacs mandate' } } : {}),
        ...(method.type === 'apple_pay' ? { card: { brand: method.brand, last4: method.last4 } } : {}),
      };
      store.sources[paymentSource.id] = paymentSource;
      store.customers[page.customer_id] = { ...store.customers[page.customer_id], primary_payment_source_id: paymentSource.id, card_status: 'valid' };
      page.state = 'succeeded';
      page.payment_source_id = paymentSource.id;
      return { page, paymentSource };
    },

    mockCancelHostedPage(hostedPageId) {
      const page = store.pages[hostedPageId];
      if (page && page.state !== 'succeeded') page.state = 'cancelled';
      return page;
    },
  };
}
