(async () => {
  const $ = (id) => document.getElementById(id);
  await Demo.loadConfig();

  let s;
  try {
    s = await Demo.api('/api/thank-you');
  } catch (err) {
    $('loading').hidden = true;
    if (err.status === 401) { window.location.replace('/en-gb/sign-up'); return; }
    $('error').textContent = err.message;
    $('error').hidden = false;
    return;
  }

  const titleCase = (t) => t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const ps = s.paymentSource;
  const label = !ps ? null
    : ps.type === 'card' ? `${titleCase(ps.brand || 'card')} ending ${ps.last4}`
    : ps.type === 'direct_debit' ? `Direct debit${ps.last4 ? ` ending ${ps.last4}` : ''}`
    : ps.type === 'apple_pay' ? 'Apple Pay' : titleCase(ps.type);

  $('company-name').textContent = s.company;
  $('avatar').textContent = `${s.firstName[0] || ''}${s.lastName[0] || ''}`.toUpperCase();
  $('loading').hidden = true;
  $('result').hidden = false;

  const status = s.subscriptionStatus.replace('_', ' ');
  if (ps) {
    $('result-title').textContent = 'Payment method added';
    $('result-text').textContent = `Thanks ${s.firstName}. ${label} is now saved for your sample subscription. You'll only be charged when your trial ends on ${Demo.formatDate(s.trialEnd)}.`;
  } else {
    $('tick').innerHTML = '!';
    $('tick').style.background = '#ffe9b3';
    $('tick').style.color = '#5b4300';
    $('result-title').textContent = 'No payment method added yet';
    $('result-text').textContent = `Your free trial is still running until ${Demo.formatDate(s.trialEnd)}, but Chargebee has no payment method on file for you. Add one so the sample subscription carries on after the trial.`;
    $('retry-btn').hidden = false;
  }

  const e = Demo.esc;
  const row = (k, v, attrs = '') => `<dt>${k}</dt><dd ${attrs}>${v}</dd>`;
  $('result-kv').innerHTML = [
    row('Plan', e(s.plan.name)),
    row('Subscription status', `<span class="chip${ps ? ' green' : ''}" data-testid="sub-status">${e(status)}</span>`),
    row('Trial ends', Demo.formatDate(s.trialEnd), 'data-testid="trial-end"'),
    s.nextBillingAt ? row('First charge', Demo.formatDate(s.nextBillingAt)) : '',
    row('Payment method', e(label || 'None'), 'data-testid="pm-label"'),
    ps ? row('Payment source', `<span class="mono">${e(ps.id)}</span>`) : '',
    row('Card status', s.cardStatus ? e(titleCase(s.cardStatus)) : 'n/a'),
    s.hostedPage ? row('Hosted page', e(titleCase(s.hostedPage.state)), 'data-testid="hp-state"') : '',
    s.referredBy ? row('Referral code', e(s.referredBy), 'data-testid="referral"') : '',
    row('Chargebee customer', `<span class="mono" data-testid="customer-id">${e(s.customerId)}</span>`),
    row('Chargebee subscription', `<span class="mono">${e(s.subscriptionId)}</span>`),
  ].join('');

  Demo.renderTrace($('trace'), s.trace);
  $('trace').open = true;
})();
