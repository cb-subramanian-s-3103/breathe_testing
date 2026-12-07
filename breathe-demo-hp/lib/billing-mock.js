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

  function newPage(type, extra) {
    const page = { id: rid('hp'), type, state: 'created', created_at: now(), expires_at: now() + 3600, object: 'hosted_page', content: {}, ...extra };
    page.url = `/mock-chargebee/pages/${page.id}`;
    store.pages[page.id] = page;
    return page;
  }

  function makeSource(customerId, method) {
    const paymentSource = {
      id: rid('pm'),
      customer_id: customerId,
      type: method.type,
      status: 'valid',
      gateway: 'mock',
      object: 'payment_source',
      ...(method.type === 'card' ? { card: { brand: method.brand, last4: method.last4, expiry_month: method.expiryMonth, expiry_year: method.expiryYear } } : {}),
      ...(method.type === 'direct_debit' ? { bank_account: { last4: method.last4, bank_name: method.scheme === 'sepa' ? 'SEPA mandate' : 'Bacs mandate' } } : {}),
      ...(method.type === 'apple_pay' ? { card: { brand: method.brand, last4: method.last4 } } : {}),
    };
    store.sources[paymentSource.id] = paymentSource;
    store.customers[customerId] = { ...store.customers[customerId], primary_payment_source_id: paymentSource.id, card_status: 'valid' };
    return paymentSource;
  }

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

    async createCheckoutPage({ customer, itemPriceId, quantity, trialEnd, redirectUrl, cancelUrl }) {
      if (!config.catalogEntries.some((e) => e.itemPriceId === itemPriceId)) throw notFound('Item price');
      return newPage('checkout_new', { redirect_url: redirectUrl, cancel_url: cancelUrl, pending: { customer, itemPriceId, quantity, trialEnd } });
    },

    async createManagePaymentSourcesPage({ customerId, redirectUrl }) {
      if (!store.customers[customerId]) throw notFound('Customer');
      return newPage('manage_payment_sources', { customer_id: customerId, redirect_url: redirectUrl });
    },

    async retrieveHostedPage(hostedPageId) {
      const page = store.pages[hostedPageId];
      if (!page) throw notFound('Hosted page');
      return page;
    },

    async acknowledgeHostedPage(hostedPageId) {
      const page = store.pages[hostedPageId];
      if (!page) throw notFound('Hosted page');
      if (page.state === 'succeeded') page.state = 'acknowledged';
      return page;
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

    async listPaymentSources(customerId) {
      return Object.values(store.sources).filter((ps) => ps.customer_id === customerId);
    },

    mockHostedPage(hostedPageId) {
      return store.pages[hostedPageId] || null;
    },

    // Stands in for the visitor finishing Chargebee's page. The checkout page is a no-card trial (billing address
    // only); a payment method is only collected on the manage-payment-sources page.
    mockCompleteHostedPage(hostedPageId, method) {
      const page = store.pages[hostedPageId];
      if (!page) throw notFound('Hosted page');
      if (page.state === 'succeeded' || page.state === 'acknowledged') return page;
      if (page.type === 'checkout_new') {
        const { customer: input, itemPriceId, quantity, trialEnd } = page.pending;
        const entry = config.catalogEntries.find((e) => e.itemPriceId === itemPriceId);
        const customer = {
          id: rid('cus'),
          first_name: input.firstName,
          last_name: input.lastName,
          email: input.email,
          company: input.company,
          phone: input.phone,
          auto_collection: 'on',
          allow_direct_debit: config.allowDirectDebit,
          ...(input.referredBy ? { cf_referred_by: input.referredBy } : {}),
          card_status: 'no_card',
          created_at: now(),
          object: 'customer',
        };
        store.customers[customer.id] = customer;
        const subscription = {
          id: rid('sub'),
          customer_id: customer.id,
          status: 'in_trial',
          trial_start: now(),
          trial_end: trialEnd,
          next_billing_at: trialEnd,
          auto_collection: 'on',
          subscription_items: [{ item_price_id: itemPriceId, item_type: 'plan', quantity, unit_price: entry.priceMinor }],
          currency_code: config.currency,
          object: 'subscription',
        };
        store.subscriptions[subscription.id] = subscription;
        page.content = { customer: { id: customer.id }, subscription: { id: subscription.id } };
      } else {
        makeSource(page.customer_id, method);
        page.content = { customer: { id: page.customer_id } };
      }
      page.state = 'succeeded';
      return page;
    },

    mockCancelHostedPage(hostedPageId) {
      const page = store.pages[hostedPageId];
      if (page && page.state !== 'succeeded' && page.state !== 'acknowledged') page.state = 'cancelled';
      return page;
    },
  };
}
