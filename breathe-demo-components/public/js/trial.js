(async () => {
  const cfg = await Demo.loadConfig();
  const e = Demo.esc;
  const $ = (id) => document.getElementById(id);
  let plan;
  try { plan = JSON.parse(sessionStorage.getItem('bdc-plan') || ''); } catch { plan = null; }
  if (!plan || !plan.itemPriceId) {
    $('chosen-plan').textContent = 'No plan selected.';
    $('form-error').textContent = 'Choose a plan on the plans page first.';
    $('form-error').hidden = false;
    $('submit-btn').disabled = true;
    return;
  }
  const unit = plan.period === 'year' ? 'annual' : 'monthly';
  $('chosen-plan').textContent = `${plan.name}, ${unit}. ${cfg.trialDays}-day free trial, no payment method.`;

  const form = $('details-form');
  const setInvalid = (name, bad, message) => {
    const g = form.querySelector(`[data-field="${name}"]`);
    if (!g) return;
    g.classList.toggle('invalid', bad);
    if (bad && message) g.querySelector('.form-error').textContent = message;
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    $('form-error').hidden = true;
    [...form.querySelectorAll('.form-group')].forEach((g) => g.classList.remove('invalid'));
    const btn = $('submit-btn');
    btn.disabled = true;
    btn.textContent = 'Creating your trial…';
    const body = {
      firstName: form.firstName.value, lastName: form.lastName.value, company: form.company.value,
      email: form.email.value, phone: form.phone.value, itemPriceId: plan.itemPriceId, terms: true,
    };
    try {
      const result = await Demo.api('/api/signup', { method: 'POST', body });
      $('details-card').hidden = true;
      $('confirm-card').hidden = false;
      $('confirm-text').textContent = `Thanks ${result.firstName}. The trial for ${result.company} runs until ${Demo.formatDate(result.trialEnd)}. Nothing is due today.`;
      const row = (k, v, attrs = '') => `<div><span>${k}</span><strong ${attrs}>${v}</strong></div>`;
      $('confirm-kv').innerHTML = [
        row('Plan', e(result.plan.name)),
        row('Email', e(result.email), 'data-testid="cust-email"'),
        row('Status', e(String(result.subscriptionStatus).replace('_', ' ')), 'data-testid="sub-status"'),
        row('Trial ends', Demo.formatDate(result.trialEnd)),
        row('Customer', e(result.customerId), 'data-testid="customer-id"'),
      ].join('');
    } catch (err) {
      if (err.fields) Object.entries(err.fields).forEach(([n, m]) => setInvalid(n, true, m));
      $('form-error').textContent = err.message;
      $('form-error').hidden = false;
      btn.disabled = false;
      btn.textContent = 'Create trial';
    }
  });
})();
