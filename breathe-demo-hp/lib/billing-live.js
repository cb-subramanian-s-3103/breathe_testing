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

    // Hosted checkout for a new subscription (full page). Chargebee collects the customer details and creates the
    // customer and the trial subscription when the visitor completes the page. No redirect_url: Chargebee shows its
    // own confirmation page.
    async createCheckoutPage({ itemPriceId, quantity, trialEnd, cancelUrl }) {
      const { hosted_page } = await chargebee.hostedPage.checkoutNewForItems({
        subscription_items: [{ item_price_id: itemPriceId, quantity }],
        subscription: { trial_end: trialEnd },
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

    // Full-page "add a payment method" page for an existing customer. No redirect_url: the visitor stays on Chargebee.
    async createManagePaymentSourcesPage({ customerId }) {
      const { hosted_page } = await chargebee.hostedPage.managePaymentSources({ customer: { id: customerId } });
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
