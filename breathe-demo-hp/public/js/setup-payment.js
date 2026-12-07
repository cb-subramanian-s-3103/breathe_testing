(async () => {
  const $ = (id) => document.getElementById(id);
  const cfg = await Demo.loadConfig();
  const showError = (message) => { $('pay-error').textContent = message || ''; $('pay-error').hidden = !message; };

  let session;
  try {
    session = await Demo.api('/api/session');
  } catch (err) {
    if (err.status === 401) { window.location.replace('/en-gb/sign-up'); return; }
    showError(err.message);
    return;
  }

  const money = (minor) => Demo.formatMoney(minor, session.plan.currency);
  const total = session.plan.unitPriceMinor * session.quantity;
  $('company-name').textContent = session.company;
  $('avatar').textContent = `${session.firstName[0] || ''}${session.lastName[0] || ''}`.toUpperCase();
  $('trial-bar').hidden = false;
  $('trial-bar-text').innerHTML = `You're on a <strong>${cfg.trialDays}-day free trial</strong>, ending on <strong>${Demo.formatDate(session.trialEnd)}</strong>.`;

  $('plan-kv').innerHTML = `
    <dt>Plan</dt><dd>${Demo.esc(session.plan.name)}</dd>
    <dt>Price</dt><dd>${money(session.plan.unitPriceMinor)} / ${Demo.esc(session.plan.periodUnit)}</dd>
    <dt>Status</dt><dd><span class="chip" data-testid="sub-status">${Demo.esc(session.subscriptionStatus.replace('_', ' '))}</span></dd>
    <dt>Chargebee customer</dt><dd class="mono" data-testid="customer-id">${Demo.esc(session.customerId)}</dd>
    <dt>Chargebee subscription</dt><dd class="mono" data-testid="subscription-id">${Demo.esc(session.subscriptionId)}</dd>`;
  $('total-kv').innerHTML = `
    <dt>Due today</dt><dd>${money(0)}</dd>
    <dt>After trial</dt><dd>${money(total)} / ${Demo.esc(session.plan.periodUnit)}</dd>`;
  Demo.renderTrace($('trace'), session.trace);

  $('pay-btn').addEventListener('click', async () => {
    showError('');
    $('pay-btn').disabled = true;
    $('pay-btn').textContent = 'Taking you to Chargebee…';
    try {
      const page = await Demo.api('/api/hosted-page', { method: 'POST', body: {} });
      window.location.assign(page.url);
    } catch (err) {
      showError(err.message);
      $('pay-btn').disabled = false;
      $('pay-btn').textContent = 'Add payment method';
    }
  });
})();
