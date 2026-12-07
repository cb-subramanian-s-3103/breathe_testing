(async () => {
  const $ = (id) => document.getElementById(id);
  await Demo.loadConfig();
  const e = Demo.esc;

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
  const c = s.customer || {};
  const fullName = [c.firstName, c.lastName].filter(Boolean).join(' ');
  $('company-name').textContent = c.company || fullName || c.email || '';
  $('avatar').textContent = ((fullName || c.email || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('')).toUpperCase();
  $('loading').hidden = true;
  $('result').hidden = false;

  const warn = (title, text) => {
    $('tick').textContent = '!';
    $('tick').style.background = '#ffe9b3';
    $('tick').style.color = '#5b4300';
    $('result-title').textContent = title;
    $('result-text').textContent = text;
  };
  const row = (k, v, attrs = '') => `<dt>${k}</dt><dd ${attrs}>${v}</dd>`;

  if (!s.completed) {
    warn('Trial sign-up not completed', 'Chargebee has not recorded a finished checkout for this session, so no trial has been started and nothing was charged.');
    $('result-kv').innerHTML = [
      row('Plan chosen', e(s.plan ? s.plan.name : 'n/a')),
      row('Checkout page', e(titleCase(s.hostedPage.state)), 'data-testid="hp-state"'),
    ].join('');
    $('back-btn').hidden = false;
    Demo.renderTrace($('trace'), s.trace);
    $('trace').open = true;
    return;
  }

  const ps = s.paymentSource;
  const label = !ps ? null
    : ps.type === 'card' ? `${titleCase(ps.brand || 'card')} ending ${ps.last4}`
    : ps.type === 'direct_debit' ? `Direct debit${ps.last4 ? ` ending ${ps.last4}` : ''}`
    : ps.type === 'apple_pay' ? 'Apple Pay' : titleCase(ps.type);
  const status = s.subscriptionStatus.replace('_', ' ');

  $('result-title').textContent = 'Your free trial has started';
  $('result-text').textContent = ps
    ? `Thanks ${c.firstName || c.email}. ${label} is saved for your sample subscription. You'll only be charged when your trial ends on ${Demo.formatDate(s.trialEnd)}.`
    : `Thanks ${c.firstName || c.email}. Your trial runs until ${Demo.formatDate(s.trialEnd)}. No payment method is on file yet, so add one to keep the sample subscription going after the trial.`;
  if (!ps) $('retry-btn').hidden = false;

  $('result-kv').innerHTML = [
    row('Plan', e(s.plan.name)),
    row('Email', e(c.email || 'n/a'), 'data-testid="cust-email"'),
    row('Name', e(fullName || 'Not given'), 'data-testid="cust-name"'),
    c.company ? row('Company', e(c.company)) : '',
    row('Subscription status', `<span class="chip green" data-testid="sub-status">${e(status)}</span>`),
    row('Trial ends', Demo.formatDate(s.trialEnd), 'data-testid="trial-end"'),
    s.nextBillingAt ? row('First charge', Demo.formatDate(s.nextBillingAt)) : '',
    row('Payment method', e(label || 'None yet'), 'data-testid="pm-label"'),
    ps ? row('Payment source', `<span class="mono">${e(ps.id)}</span>`) : '',
    row('Card status', s.cardStatus ? e(titleCase(s.cardStatus)) : 'n/a'),
    row('Checkout page', e(titleCase(s.hostedPage.state)), 'data-testid="hp-state"'),
    c.referredBy ? row('Referral code', e(c.referredBy), 'data-testid="referral"') : '',
    row('Chargebee customer', `<span class="mono" data-testid="customer-id">${e(s.customerId)}</span>`),
    row('Chargebee subscription', `<span class="mono">${e(s.subscriptionId)}</span>`),
  ].join('');

  $('retry-btn').addEventListener('click', async () => {
    $('retry-btn').disabled = true;
    try {
      const page = await Demo.api('/api/hosted-page', { method: 'POST', body: {} });
      window.location.assign(page.url);
    } catch (err) {
      $('error').textContent = err.message;
      $('error').hidden = false;
      $('retry-btn').disabled = false;
    }
  });

  Demo.renderTrace($('trace'), s.trace);
  $('trace').open = true;
})();
