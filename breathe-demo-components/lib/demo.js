import { getConfig } from './config.js';
import createLiveBilling from './billing-live.js';
import createMockBilling from './billing-mock.js';
import { HttpError } from './http.js';
import { getSession } from './session.js';
import { getIdentity } from '../cursor/identity.js';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MOCK_METHODS = ['card', 'apple_pay', 'direct_debit'];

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

export function requireSession(request) {
  const sess = getSession(request);
  if (!sess || !sess.customerId) throw new HttpError(401, 'No sign-up in progress. Please start a trial first.');
  return sess;
}

// The signed cookie names the customer, and in live mode it must also be the viewer who created that trial.
// A copied cookie used by a different signed-in viewer is refused.
export async function requireOwnedSession(request) {
  const sess = requireSession(request);
  const config = getConfig();
  if (!config.mock) {
    const identity = await getIdentity(request);
    if (!identity.verified || !sess.owner || identity.sub !== sess.owner) {
      throw new HttpError(403, 'This trial belongs to a different signed-in viewer.');
    }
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
  paymentSource: sess.paymentSource || null,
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
