import { getConfig } from '../../../lib/config.js';
import { HttpError, handle, json, readJson } from '../../../lib/http.js';
import { guardCreate } from '../../../lib/guard.js';
import {
  EMAIL_RE, EMPLOYEE_BANDS, REFERRAL_MAX, billingFor, publicSummary, traced,
} from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const POST = handle(async (request) => {
  const config = getConfig();
  await guardCreate(request, 'signup');
  const b = await readJson(request);
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const fields = {};
  const firstName = str(b.firstName).slice(0, 100);
  const lastName = str(b.lastName).slice(0, 100);
  const email = str(b.email).slice(0, 200);
  const company = str(b.name).slice(0, 200);
  const phone = str(b.contactNumber).slice(0, 40);
  const quantityBand = String(b.numberOfEmployees || '');
  const referredBy = str(b.referredBy).slice(0, REFERRAL_MAX);
  if (!firstName) fields.firstName = 'Please enter your first name';
  if (!lastName) fields.lastName = 'Please enter your last name';
  if (!EMAIL_RE.test(email)) fields.email = 'Please enter a valid email address, e.g. name@example.com';
  if (!company) fields.name = 'Please enter the name of your company';
  if (!config.catalogEntries.some((e) => e.itemPriceId === b.itemPriceId)) fields.itemPriceId = 'Please choose a plan to trial';
  if (!EMPLOYEE_BANDS[quantityBand]) fields.numberOfEmployees = 'Please select the number of employees in your company';
  if (phone.replace(/\D/g, '').length < 7) fields.contactNumber = 'Please enter a valid phone number';
  if (!b.terms) fields.terms = 'Please accept the terms and conditions';
  if (Object.keys(fields).length) throw new HttpError(422, 'Please check the highlighted fields.', fields);

  const sess = { trace: [] };
  const billing = billingFor(config, sess);
  const choice = config.catalogEntries.find((e) => e.itemPriceId === b.itemPriceId);
  const quantity = 1;
  const trialEnd = Math.floor(Date.now() / 1000) + config.trialDays * 86400;

  const plan = await traced(config, sess, 'GET', `/item_prices/${choice.itemPriceId}`, () => billing.getPlan(choice.itemPriceId));
  plan.name = `${choice.planName} (${choice.periodUnit === 'year' ? 'annual' : 'monthly'})`;
  const customer = await traced(config, sess, 'POST', '/customers', () =>
    billing.createCustomer({
      firstName, lastName, email, company, phone, referredBy,
      metaData: { employee_band: EMPLOYEE_BANDS[quantityBand], how_heard: str(b.howHeard).slice(0, 100) || 'Not Set', source: 'demo-hr-components' },
    }));
  const subscription = await traced(config, sess, 'POST', `/customers/${customer.id}/subscription_for_items`, () =>
    billing.createTrialSubscription(customer.id, { itemPriceId: choice.itemPriceId, quantity, trialEnd }));

  Object.assign(sess, {
    customerId: customer.id,
    subscriptionId: subscription.id,
    subscriptionStatus: subscription.status,
    trialEnd: subscription.trial_end || trialEnd,
    email, firstName, lastName, company, referredBy,
    paymentIntentId: null,
    paymentSource: null,
    quantity,
    employeesLabel: EMPLOYEE_BANDS[quantityBand],
    unitPriceMinor: plan.unitPriceMinor,
    plan,
  });
  return json(request, { ok: true, redirect: '/account/setup_payment', ...publicSummary(sess) }, { status: 201, sess });
});
