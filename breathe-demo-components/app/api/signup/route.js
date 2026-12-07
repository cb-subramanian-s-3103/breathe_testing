import { getConfig } from '../../../lib/config.js';
import { HttpError, handle, json, readJson } from '../../../lib/http.js';
import { guardCreate } from '../../../lib/guard.js';
import { EMAIL_RE, billingFor, publicSummary, traced } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// Creates the customer and the 14-day no-card trial with the API. No hosted page and no redirect off the app.
// The viewer check and rate limit run before the body is read. The signed-in viewer is stored on the session so
// later payment calls can refuse a different viewer.
export const POST = handle(async (request) => {
  const config = getConfig();
  const owner = await guardCreate(request, 'signup');
  const b = await readJson(request);
  // The password field is a demo-only control. Drop it before anything else reads the body.
  if (b && typeof b === 'object') delete b.password;
  const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const fields = {};
  const firstName = str(b.firstName, 100);
  const lastName = str(b.lastName, 100);
  const email = str(b.email, 200);
  const company = str(b.company, 200);
  const phone = str(b.phone, 40);
  const howHeard = str(b.howHeard, 100);
  const referredBy = str(b.referredBy, 50);
  if (!firstName) fields.firstName = 'Please enter your first name';
  if (!lastName) fields.lastName = 'Please enter your last name';
  if (!EMAIL_RE.test(email)) fields.email = 'Please enter a valid email address, e.g. name@example.com';
  if (!company) fields.company = 'Please enter the name of your company';
  if (phone.replace(/\D/g, '').length < 7) fields.phone = 'Please enter a valid phone number';
  if (!config.catalogEntries.some((e) => e.itemPriceId === b.itemPriceId)) fields.itemPriceId = 'Please choose a plan to trial';
  if (!b.terms) fields.terms = 'Please confirm you understand this is a simulated demo';
  if (Object.keys(fields).length) throw new HttpError(422, 'Please check the highlighted fields.', fields);

  const sess = { trace: [], owner };
  const billing = billingFor(config, sess);
  const choice = config.catalogEntries.find((e) => e.itemPriceId === b.itemPriceId);
  const planRecord = config.catalog.plans.find((p) => p.id === choice.planId);
  const quantity = 1;
  const trialEnd = Math.floor(Date.now() / 1000) + config.trialDays * 86400;

  const plan = await traced(config, sess, 'GET', `/item_prices/${choice.itemPriceId}`, () => billing.getPlan(choice.itemPriceId));
  plan.name = `${choice.planName} (${choice.periodUnit === 'year' ? 'annual' : 'monthly'})`;
  const customer = await traced(config, sess, 'POST', '/customers', () =>
    billing.createCustomer({
      firstName, lastName, email, company, phone,
      metaData: {
        employee_band: planRecord && planRecord.employeeBand,
        how_heard: howHeard || 'Not Set',
        ...(referredBy ? { referred_by: referredBy } : {}),
        source: 'demo-hr-components',
      },
    }));
  const subscription = await traced(config, sess, 'POST', `/customers/${customer.id}/subscription_for_items`, () =>
    billing.createTrialSubscription(customer.id, { itemPriceId: choice.itemPriceId, quantity, trialEnd }));

  Object.assign(sess, {
    customerId: customer.id,
    subscriptionId: subscription.id,
    subscriptionStatus: subscription.status,
    trialEnd: subscription.trial_end || trialEnd,
    email, firstName, lastName, company, phone,
    paymentIntentId: null,
    paymentSource: null,
    quantity,
    employeesLabel: (planRecord && planRecord.employeeBand) || '',
    unitPriceMinor: plan.unitPriceMinor,
    plan,
  });
  return json(request, { ok: true, ...publicSummary(sess), trace: sess.trace }, { status: 201, sess });
});
