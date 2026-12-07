(async () => {
  const $ = (id) => document.getElementById(id);
  const embedded = new URLSearchParams(location.search).get('embed') === '1' && window.parent !== window;
  if (embedded) document.body.classList.add('cb-embed');
  const tellParent = (event) => window.parent.postMessage({ source: 'mock-chargebee', event }, location.origin);
  const pageId = encodeURIComponent(location.pathname.split('/').pop());
  const showError = (m) => { $('cb-error').textContent = m || ''; $('cb-error').hidden = !m; };
  const post = async (path, body) => {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  };

  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const info = await fetch(`/api/mock/hosted-page/${pageId}`).then((r) => r.json()).catch(() => null);
  const money = (minor) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: (info && info.currency) || 'GBP' }).format(minor / 100);
  if (info && info.summary) {
    const sm = info.summary;
    $('cb-title').textContent = 'Checkout';
    $('cb-subtitle').textContent = 'Enter your details and confirm your plan. Simulated: no payment is taken today, and no card is needed to start the trial.';
    $('cb-methods').hidden = true;
    $('cb-checkout').hidden = false;
    $('cb-summary').hidden = false;
    $('cb-summary').innerHTML = `<dl><dt>Plan</dt><dd>${esc(sm.plan)}</dd><dt>Free trial ends</dt><dd>${new Date(sm.trialEnd * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</dd><dt>Due today</dt><dd>${money(0)}</dd><dt>Then</dt><dd>${money(sm.priceMinor)} / ${esc(sm.periodUnit)}</dd></dl>`;
  }

  document.querySelectorAll('.cb-tab').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('.cb-tab').forEach((t) => t.classList.toggle('active', t === tab));
    document.querySelectorAll('.cb-pane').forEach((p) => p.classList.toggle('active', p.dataset.pane === tab.dataset.m));
    showError('');
  }));

  function showDone(title, text) {
    ['cb-summary', 'cb-checkout', 'cb-methods', 'cb-cancel', 'cb-error'].forEach((id) => { $(id).hidden = true; });
    $('cb-title').textContent = 'Confirmation';
    $('cb-subtitle').textContent = '';
    $('cb-done-title').textContent = title;
    $('cb-done-text').textContent = text;
    $('cb-done').hidden = false;
  }

  async function complete(method, extra) {
    showError('');
    try {
      const { type } = await post(`/api/mock/hosted-page/${pageId}/complete`, { method, ...extra });
      if (embedded && type !== 'checkout_new') { tellParent('success'); return; }
      if (type === 'checkout_new') showDone('Your free trial has started', 'Thank you. Your trial subscription has been set up. No payment is due today.');
      else showDone('Payment method saved', 'Thank you. The payment method has been added to your account.');
    } catch (err) {
      showError(err.message);
    }
  }

  $('cb-subscribe').addEventListener('click', () => {
    const v = (id) => $(id).value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('cb-email'))) return showError('Please enter a valid email address.');
    if (!v('cb-bfirst') || !v('cb-blast') || !v('cb-addr1') || !v('cb-city') || !v('cb-state') || !v('cb-country')) {
      return showError('Please complete your billing address.');
    }
    complete(undefined, { customer: { email: v('cb-email'), firstName: v('cb-first'), lastName: v('cb-last') } });
  });
  $('cb-save-card').addEventListener('click', () => {
    const digits = $('cb-number').value.replace(/\D/g, '');
    if (!$('cb-name').value.trim() || digits.length < 13 || !$('cb-expiry').value.trim() || $('cb-cvc').value.trim().length < 3) {
      return showError('Please complete all card details.');
    }
    complete('card', { declineCard: digits === '4000000000000002' });
  });
  $('cb-apple').addEventListener('click', () => complete('apple_pay'));
  $('cb-save-dd').addEventListener('click', () => {
    if (!$('cb-holder').value.trim() || $('cb-sort').value.replace(/\D/g, '').length !== 6 || $('cb-account').value.replace(/\D/g, '').length < 7 || !$('cb-mandate').checked) {
      return showError('Please complete the account details and accept the mandate.');
    }
    complete('direct_debit');
  });
  $('cb-cancel').addEventListener('click', async () => {
    try {
      const { redirect } = await post(`/api/mock/hosted-page/${pageId}/cancel`);
      if (embedded && info && info.type === 'checkout_new') {
        tellParent('cancelled');
        showDone('Cancelled', 'Nothing was saved and nothing was charged.');
      } else if (embedded && !redirect) tellParent('close');
      else if (redirect) window.location.assign(redirect);
      else showDone('Cancelled', 'Nothing was saved and nothing was charged.');
    } catch (err) { showError(err.message); }
  });
})();
