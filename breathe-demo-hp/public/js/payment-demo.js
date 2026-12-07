(async () => {
  const $ = (id) => document.getElementById(id);
  await Demo.loadConfig();
  const e = Demo.esc;
  const titleCase = (t) => String(t || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const row = (k, v, attrs = '') => `<dt>${k}</dt><dd ${attrs}>${v}</dd>`;
  const label = (ps) => (ps.type === 'card' ? `${titleCase(ps.brand || 'card')} ending ${e(ps.last4)}`
    : ps.type === 'direct_debit' ? `Direct debit${ps.last4 ? ` ending ${e(ps.last4)}` : ''}`
    : ps.type === 'apple_pay' ? 'Apple Pay' : titleCase(ps.type));
  const sections = ['no-checkout', 'pending', 'ready'];
  const show = (name) => sections.forEach((s) => { $(s).hidden = s !== name; });

  async function load() {
    $('loading').hidden = false;
    $('error').hidden = true;
    show(null);
    let s;
    try {
      s = await Demo.api('/api/payment-demo');
    } catch (err) {
      $('loading').hidden = true;
      $('error').textContent = err.message;
      $('error').hidden = false;
      return;
    }
    $('loading').hidden = true;
    if (s.state === 'none') { show('no-checkout'); return; }
    if (s.state === 'pending') {
      const why = s.checkoutState === 'cancelled' ? 'It was cancelled'
        : s.checkoutState === 'expired' ? 'It expired' : 'Chargebee has not recorded it as finished';
      $('pending-text').textContent = `${why}, so no customer exists yet${s.plan ? ` for ${s.plan.name}` : ''}. Finish the trial checkout on Chargebee, or start a new one, then check again.`;
      show('pending');
      Demo.renderTrace($('trace'), s.trace);
      return;
    }
    const c = s.customer;
    const name = [c.firstName, c.lastName].filter(Boolean).join(' ');
    $('customer-kv').innerHTML = [
      s.plan ? row('Plan', e(s.plan.name)) : '',
      name ? row('Name', e(name), 'data-testid="cust-name"') : '',
      row('Email', e(c.email || 'n/a'), 'data-testid="cust-email"'),
      s.subscription ? row('Subscription', `<span class="chip green" data-testid="sub-status">${e(titleCase(s.subscription.status))}</span>`) : '',
      s.subscription && s.subscription.trialEnd ? row('Trial ends', Demo.formatDate(s.subscription.trialEnd), 'data-testid="trial-end"') : '',
      row('Card status', e(titleCase(c.cardStatus || 'n/a'))),
    ].join('');
    $('sources').innerHTML = s.paymentSources.length
      ? s.paymentSources.map((ps) => `<li><span>${label(ps)}</span><span>${e(titleCase(ps.status))}</span></li>`).join('')
      : '<li data-testid="no-sources"><span>None yet</span></li>';
    show('ready');
    Demo.renderTrace($('trace'), s.trace);
  }

  $('refresh-btn').addEventListener('click', load);
  $('payment-btn').addEventListener('click', async () => {
    const btn = $('payment-btn');
    btn.disabled = true;
    btn.textContent = 'Taking you to Chargebee…';
    try {
      const result = await Demo.api('/api/hosted-page', { method: 'POST', body: {} });
      window.location.assign(result.url);
    } catch (err) {
      $('error').textContent = err.message;
      $('error').hidden = false;
      btn.disabled = false;
      btn.textContent = 'Add a payment method';
    }
  });
  await load();
})();
