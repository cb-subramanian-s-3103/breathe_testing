(async () => {
  const $ = (id) => document.getElementById(id);
  const cfg = await Demo.loadConfig();
  const e = Demo.esc;
  const showError = (message) => { $('pay-error').textContent = message || ''; $('pay-error').hidden = !message; };

  let session;
  try {
    session = await Demo.api('/api/session');
  } catch (err) {
    if (err.status === 401) {
      $('loading').hidden = true;
      document.getElementById('no-trial').hidden = false;
      return;
    }
    showError(err.message);
    return;
  }

  const money = (minor) => Demo.formatMoney(minor, session.plan.currency);
  const total = session.plan.unitPriceMinor * session.quantity;
  document.getElementById('has-trial').hidden = false;
  $('trial-bar-text').innerHTML = `You're on a sample <strong>${e(cfg.trialDays)}-day free trial</strong>, ending on <strong>${e(Demo.formatDate(session.trialEnd))}</strong>.`;

  $('plan-kv').innerHTML = `
    <dt>Plan</dt><dd>${e(session.plan.name)}</dd>
    <dt>Employees</dt><dd>${e(session.employees)}</dd>
    <dt>Price</dt><dd>${e(money(session.plan.unitPriceMinor))} / ${e(session.plan.periodUnit)}${session.quantity > 1 ? ' per employee' : ''}</dd>
    <dt>Status</dt><dd><span class="chip" data-testid="sub-status">${e(session.subscriptionStatus.replace('_', ' '))}</span></dd>
    <dt>Chargebee customer</dt><dd class="mono" data-testid="customer-id">${e(session.customerId)}</dd>
    <dt>Chargebee subscription</dt><dd class="mono" data-testid="subscription-id">${e(session.subscriptionId)}</dd>`;
  $('total-kv').innerHTML = `
    <dt>Due today</dt><dd>${e(money(0))}</dd>
    <dt>After trial</dt><dd>${e(money(total))} / ${e(session.plan.periodUnit)}</dd>`;
  Demo.renderTrace($('trace'), session.trace);

  async function loadChargebeeJs() {
    if (window.Chargebee) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://js.chargebee.com/v2/chargebee.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Could not load Chargebee.js from js.chargebee.com'));
      document.head.appendChild(s);
    });
  }

  const WALLETS = ['apple_pay', 'google_pay'];
  let saving = false;
  let paymentComponent;

  async function showSuccess(paymentIntent) {
    const result = await Demo.api('/api/payment-source', { method: 'POST', body: { paymentIntentId: paymentIntent.id } });
    const ps = result.paymentSource;
    const titleCase = (t) => t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const label = ps.type === 'card' ? `${titleCase(ps.brand || 'card')} ending ${ps.last4}`
      : ps.type === 'direct_debit' ? `Direct debit${ps.last4 ? ` ending ${ps.last4}` : ''}`
      : ps.type === 'apple_pay' ? 'Apple Pay' : ps.type;
    $('pay-card').hidden = true;
    $('success-card').hidden = false;
    $('success-text').textContent = `Thanks ${result.firstName}. ${label} is now the payment method for the sample subscription. It would only be charged when the trial ends on ${Demo.formatDate(result.trialEnd)}.`;
    $('success-kv').innerHTML = `
      <dt>Payment method</dt><dd data-testid="pm-label">${e(label)}</dd>
      <dt>Type</dt><dd>${e(ps.type.replace('_', ' '))}</dd>
      <dt>Payment source</dt><dd class="mono">${e(ps.id)}</dd>
      <dt>Subscription status</dt><dd><span class="chip green">${e(result.subscriptionStatus.replace('_', ' '))}</span></dd>`;
    Demo.renderTrace($('trace'), result.trace);
    $('trace').open = true;
  }

  const callbacks = {
    onPaymentMethodChange(arg) {
      const type = typeof arg === 'string' ? arg : arg && (arg.type || arg.paymentMethodType || arg.name);
      $('save-btn').hidden = WALLETS.includes(type);
    },
    async onSuccess(paymentIntent) {
      try {
        await showSuccess(paymentIntent);
      } catch (err) {
        showError(err.message);
        saving = false;
        $('save-btn').disabled = false;
        $('save-btn').textContent = 'Save payment method';
      }
    },
    onError(error) {
      console.error('[payment component]', error);
      saving = false;
      $('save-btn').disabled = false;
      $('save-btn').textContent = 'Save payment method';
      showError(error && error.message ? error.message : 'We could not authorise that payment method.');
      return false;
    },
  };

  try {
    const paymentIntent = await Demo.api('/api/payment-intent', { method: 'POST', body: {} });
    let cb;
    if (cfg.mode === 'live') {
      await loadChargebeeJs();
      cb = window.Chargebee.init({ site: cfg.site, publishableKey: cfg.publishableKey });
    } else {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = '/js/mock-components.js';
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
      cb = window.MockChargebee.init();
    }
    const components = cb.components({
      locale: 'en',
      style: {
        theme: { accentColor: 'blue', appearance: 'light', radius: 'large' },
        variables: { defaultFontFamily: 'system-ui, sans-serif' },
      },
    });
    paymentComponent = components.create('payment', {
      paymentIntent,
      layout: { type: 'tab', showRadioButtons: true },
      paymentMethods: { allowed: cfg.paymentMethods, sortOrder: cfg.paymentMethods },
    }, callbacks);
    await paymentComponent.mount('#payment-component');
    $('loading').hidden = true;
    $('save-btn').hidden = false;
    const box = $('payment-component');
    const shown = (id, words) => !!box.querySelector(`[data-m="${id}"]`) || words.some((w) => box.innerText.toLowerCase().includes(w));
    const line = (id, label, words) => {
      if (!cfg.paymentMethods.includes(id)) return '';
      return shown(id, words)
        ? `${label} is available on this site.`
        : `${label} is not enabled on this site's payment gateways, so it is not shown.`;
    };
    $('method-status').textContent = ['Card is offered.', line('apple_pay', 'Apple Pay', ['apple pay']), line('direct_debit', 'Direct debit', ['direct debit', 'bank account'])].filter(Boolean).join(' ');
    $('method-status').hidden = false;
  } catch (err) {
    $('loading').hidden = true;
    showError(err.message);
    return;
  }

  $('save-btn').addEventListener('click', async () => {
    if (saving) return;
    showError('');
    saving = true;
    $('save-btn').disabled = true;
    $('save-btn').textContent = 'Authorising…';
    // validate() is required before confirm() when using our own button instead of Chargebee's payment-button component.
    const ok = await paymentComponent.validate();
    if (!ok) {
      saving = false;
      $('save-btn').disabled = false;
      $('save-btn').textContent = 'Save payment method';
      return;
    }
    await paymentComponent.confirm();
  });
})();
