import { getConfig } from './config.js';
import createLiveBilling from './billing-live.js';
import createMockBilling from './billing-mock.js';

// Sample employee bands: the first screen only uses them to suggest a plan.
export const EMPLOYEE_BANDS = {
  4: '1-4', 10: '5-10', 20: '11-20', 50: '21-50', 100: '51-100', 150: '101-150', 200: '151-200', 250: '201-250',
};
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MOCK_METHODS = {
  card: { type: 'card', brand: 'visa', last4: '4242', expiryMonth: 12, expiryYear: 2030 },
  direct_debit: { type: 'direct_debit', last4: '2345', scheme: 'bacs' },
  apple_pay: { type: 'apple_pay', brand: 'visa', last4: '4242' },
};

export function billingFor(config, sess) {
  if (!config.mock) return createLiveBilling(config);
  sess.mock ||= {};
  return createMockBilling(config, sess.mock);
}

export async function traced(config, sess, method, endpoint, fn) {
  const entry = { at: new Date().toISOString(), method, endpoint, mock: config.mock };
  try {
    const result = await fn();
    entry.status = 'ok';
    return result;
  } catch (err) {
    entry.status = 'error';
    entry.error = err.api_error_code || err.message;
    throw err;
  } finally {
    sess.trace = [...(sess.trace || []), entry];
  }
}

// The visitor's most recent checkout is the hosted page id kept in the signed session cookie. Whether it finished, and
// which customer it created, is always read from Chargebee: nothing the browser sends can name a customer.
export async function latestCheckout(config, sess, billing) {
  if (!sess || !sess.checkoutPageId) return { state: 'none' };
  let page;
  try {
    page = await traced(config, sess, 'GET', `/hosted_pages/${sess.checkoutPageId}`, () => billing.retrieveHostedPage(sess.checkoutPageId));
  } catch (err) {
    if (err.api_error_code === 'resource_not_found') return { state: 'pending', pageState: 'expired' };
    throw err;
  }
  const content = page.content || {};
  const done = page.state === 'succeeded' || page.state === 'acknowledged';
  if (!done || !content.customer || !content.customer.id) return { state: 'pending', pageState: page.state };
  if (page.state === 'succeeded') {
    await traced(config, sess, 'POST', `/hosted_pages/${page.id}/acknowledge`, () => billing.acknowledgeHostedPage(page.id)).catch(() => null);
  }
  return {
    state: 'ready',
    pageState: page.state,
    customerId: content.customer.id,
    subscriptionId: content.subscription && content.subscription.id,
  };
}

export function describePaymentSource(ps) {
  return {
    id: ps.id,
    type: ps.type,
    status: ps.status,
    gateway: ps.gateway,
    brand: ps.card && ps.card.brand,
    last4: (ps.card && ps.card.last4) || (ps.bank_account && ps.bank_account.last4) || null,
    expiry: ps.card && ps.card.expiry_month ? `${String(ps.card.expiry_month).padStart(2, '0')}/${ps.card.expiry_year}` : null,
    bankName: ps.bank_account && ps.bank_account.bank_name,
  };
}

export { getConfig };
