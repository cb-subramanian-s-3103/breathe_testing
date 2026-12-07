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

    // Hosted checkout for a new subscription (full page). Chargebee creates the customer and the trial subscription
    // when the visitor completes the page; the details below only prefill it.
    async createCheckoutPage({ customer, itemPriceId, quantity, trialEnd, redirectUrl, cancelUrl }) {
      const { hosted_page } = await chargebee.hostedPage.checkoutNewForItems({
        subscription_items: [{ item_price_id: itemPriceId, quantity }],
        subscription: { trial_end: trialEnd },
        customer: {
          first_name: customer.firstName,
          last_name: customer.lastName,
          email: customer.email,
          company: customer.company,
          phone: customer.phone,
          ...(customer.referredBy ? { cf_referred_by: customer.referredBy } : {}),
        },
        redirect_url: redirectUrl,
        cancel_url: cancelUrl,
      });
      return hosted_page;
    },

    async getSubscription(subscriptionId) {
      const { subscription } = await chargebee.subscription.retrieve(subscriptionId);
      return subscription;
    },

    async retrieveCustomer(customerId) {
      const { customer } = await chargebee.customer.retrieve(customerId);
      return customer;
    },

    // Full-page "add a payment method" page for an existing customer.
    async createManagePaymentSourcesPage({ customerId, redirectUrl }) {
      const { hosted_page } = await chargebee.hostedPage.managePaymentSources({
        customer: { id: customerId },
        redirect_url: redirectUrl,
      });
      return hosted_page;
    },

    async retrieveHostedPage(hostedPageId) {
      const { hosted_page } = await chargebee.hostedPage.retrieve(hostedPageId);
      return hosted_page;
    },

    async acknowledgeHostedPage(hostedPageId) {
      const { hosted_page } = await chargebee.hostedPage.acknowledge(hostedPageId);
      return hosted_page;
    },

    async listPaymentSources(customerId) {
      const { list } = await chargebee.paymentSource.list({ 'customer_id[is]': customerId, limit: 10 });
      return list.map((row) => row.payment_source);
    },
  };
}
