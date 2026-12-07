import { getConfig } from './config.js';
import createLiveBilling from './billing-live.js';
import createMockBilling from './billing-mock.js';
import { HttpError } from './http.js';
import { getSession } from './session.js';

// Sample employee bands for the sign-up form.
export const EMPLOYEE_BANDS = {
  4: '1-4', 10: '5-10', 20: '11-20', 50: '21-50', 100: '51-100', 150: '101-150', 200: '151-200', 250: '201-250',
};
export const REFERRAL_MAX = 50;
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

// A session exists once a checkout page was created (hostedPageId); the customer id is only known after Chargebee
// has completed the checkout, so routes that act on the customer ask for it explicitly.
export function requireSession(request, { customer = false } = {}) {
  const sess = getSession(request);
  if (!sess || !sess.hostedPageId || (customer && !sess.customerId)) {
    throw new HttpError(401, 'No sign-up in progress. Please start a trial first.');
  }
  return sess;
}

export const publicSummary = (sess) => ({
  customerId: sess.customerId,
  subscriptionId: sess.subscriptionId,
  email: sess.email,
  firstName: sess.firstName,
  lastName: sess.lastName,
  company: sess.company,
  employees: sess.employeesLabel,
  quantity: sess.quantity,
  trialEnd: sess.trialEnd,
  subscriptionStatus: sess.subscriptionStatus,
  plan: sess.plan,
  referredBy: sess.referredBy || null,
});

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
