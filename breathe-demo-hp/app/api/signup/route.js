import { getConfig } from '../../../lib/config.js';
import { HttpError, handle, json, readJson } from '../../../lib/http.js';
import { guardCreate } from '../../../lib/guard.js';
import { publicOrigin } from '../../../lib/session.js';
import { billingFor, publicSummary, traced } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

// Step 1: only the plan is chosen here. The server asks Chargebee for a hosted checkout page that carries the chosen
// item price and a trial end. No customer details are sent: the hosted checkout collects them. Nothing is created in
// Chargebee yet; Chargebee creates the customer and the trial subscription when the visitor completes the page.
export const POST = handle(async (request) => {
  const config = getConfig();
  await guardCreate(request, 'signup');
  const b = await readJson(request);
  const fields = {};
  if (!config.catalogEntries.some((e) => e.itemPriceId === b.itemPriceId)) fields.itemPriceId = 'Please choose a plan to trial';
  if (!b.terms) fields.terms = 'Please confirm you understand this is a simulated demo';
  if (Object.keys(fields).length) throw new HttpError(422, 'Please check the highlighted fields.', fields);

  const sess = { trace: [] };
  const billing = billingFor(config, sess);
  const choice = config.catalogEntries.find((e) => e.itemPriceId === b.itemPriceId);
  const quantity = 1;
  const trialEnd = Math.floor(Date.now() / 1000) + config.trialDays * 86400;
  const origin = publicOrigin(request);

  const plan = await traced(config, sess, 'GET', `/item_prices/${choice.itemPriceId}`, () => billing.getPlan(choice.itemPriceId));
  plan.name = `${choice.planName} (${choice.periodUnit === 'year' ? 'annual' : 'monthly'})`;
  const page = await traced(config, sess, 'POST', '/hosted_pages/checkout_new_for_items', () =>
    billing.createCheckoutPage({
      itemPriceId: choice.itemPriceId,
      quantity,
      trialEnd,
      redirectUrl: `${origin}/account/payment/return`,
      cancelUrl: `${origin}/en-gb/sign-up?checkout=cancelled`,
    }));

  Object.assign(sess, {
    hostedPageId: page.id,
    hostedPageType: 'checkout_new',
    quantity,
    trialEnd,
    subscriptionStatus: null,
    plan,
  });
  return json(request, { ok: true, url: page.url, hostedPageId: page.id, expiresAt: page.expires_at }, { status: 201, sess });
});
