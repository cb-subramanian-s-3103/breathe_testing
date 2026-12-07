import crypto from 'node:crypto';

const rid = (prefix) => `${prefix}_mock_${crypto.randomBytes(7).toString('hex')}`;
const now = () => Math.floor(Date.now() / 1000);
const notFound = (what) => Object.assign(new Error(`${what} not found`), { api_error_code: 'resource_not_found' });

// Chargebee-shaped stand-in used when no credentials are configured. It keeps no state of its own: every object
// lives in `store`, which the caller keeps inside the signed session cookie, so it survives separate invocations.
export default function createMockBilling(config, store) {
  store.customers ||= {};
  store.subscriptions ||= {};
  store.intents ||= {};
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

    async createPaymentIntent({ customerId, amountMinor, currency }) {
      if (!store.customers[customerId]) throw notFound('Customer');
      const intent = {
        id: rid('pi'),
        customer_id: customerId,
        amount: amountMinor,
        currency_code: currency,
        status: 'inited',
        payment_method_type: 'card',
        created_at: now(),
        expires_at: now() + 1800,
        object: 'payment_intent',
      };
      // Only the latest intent is kept so the session cookie stays small across page reloads.
      store.intents = { [intent.id]: intent };
      return intent;
    },

    // Mock only: the real Payment Component talks to Chargebee directly to authorise the intent.
    authorizeMockIntent(intentId, method) {
      const intent = store.intents[intentId];
      if (!intent) throw notFound('Payment intent');
      intent.status = 'authorized';
      intent.payment_method_type = method.type;
      intent.mock_method = method;
      return intent;
    },

    async attachPaymentIntent(customerId, paymentIntentId) {
      const intent = store.intents[paymentIntentId];
      if (!intent || intent.customer_id !== customerId) throw notFound('Payment intent');
      if (intent.status !== 'authorized') {
        throw Object.assign(new Error(`Payment intent is ${intent.status}, expected authorized`), { api_error_code: 'payment_intent_invalid_state' });
      }
      const m = intent.mock_method;
      const paymentSource = {
        id: rid('pm'),
        customer_id: customerId,
        type: m.type,
        status: 'valid',
        gateway: 'mock',
        object: 'payment_source',
        ...(m.type === 'card' ? { card: { brand: m.brand, last4: m.last4, expiry_month: m.expiryMonth, expiry_year: m.expiryYear } } : {}),
        ...(m.type === 'direct_debit' ? { bank_account: { last4: m.last4, bank_name: m.scheme === 'sepa' ? 'SEPA mandate' : 'Bacs mandate' } } : {}),
        ...(m.type === 'apple_pay' ? { card: { brand: m.brand, last4: m.last4 } } : {}),
      };
      intent.status = 'consumed';
      store.sources = { [paymentSource.id]: paymentSource };
      const customer = { ...store.customers[customerId], primary_payment_source_id: paymentSource.id, card_status: 'valid' };
      store.customers[customerId] = customer;
      return { customer, paymentSource };
    },
  };
}
