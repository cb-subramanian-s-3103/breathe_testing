import Chargebee from 'chargebee';

// Thin wrapper over the official Chargebee Node SDK. Server-side only; the API key never reaches the browser.
export default function createLiveBilling(config) {
  const chargebee = new Chargebee({ site: config.site, apiKey: config.apiKey });

  return {
    async getPlan(itemPriceId) {
      const { item_price: ip } = await chargebee.itemPrice.retrieve(itemPriceId);
      return {
        id: ip.id,
        name: ip.external_name || ip.name,
        currency: ip.currency_code,
        unitPriceMinor: ip.price || 0,
        periodUnit: ip.period_unit,
        period: ip.period,
      };
    },

    async createCustomer(input) {
      const { customer } = await chargebee.customer.create({
        first_name: input.firstName,
        last_name: input.lastName,
        email: input.email,
        company: input.company,
        phone: input.phone,
        auto_collection: 'on',
        allow_direct_debit: config.allowDirectDebit,
        meta_data: input.metaData,
        ...(input.referredBy ? { cf_referred_by: input.referredBy } : {}),
      });
      return customer;
    },

    async createTrialSubscription(customerId, { itemPriceId, quantity, trialEnd }) {
      const { subscription } = await chargebee.subscription.createWithItems(customerId, {
        subscription_items: [{ item_price_id: itemPriceId, quantity }],
        trial_end: trialEnd,
        auto_collection: 'on',
      });
      return subscription;
    },

    async getSubscription(subscriptionId) {
      const { subscription } = await chargebee.subscription.retrieve(subscriptionId);
      return subscription;
    },

    async createPaymentIntent({ customerId, amountMinor, currency }) {
      const params = { customer_id: customerId, amount: amountMinor, currency_code: currency };
      if (config.gatewayAccountId) params.gateway_account_id = config.gatewayAccountId;
      const { payment_intent } = await chargebee.paymentIntent.create(params);
      return payment_intent;
    },

    async attachPaymentIntent(customerId, paymentIntentId) {
      const { customer, payment_source } = await chargebee.paymentSource.createUsingPaymentIntent({
        customer_id: customerId,
        replace_primary_payment_source: true,
        payment_intent: { id: paymentIntentId },
      });
      return { customer, paymentSource: payment_source };
    },
  };
}
