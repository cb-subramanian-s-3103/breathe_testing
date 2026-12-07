(async () => {
  const $ = (id) => document.getElementById(id);
  const pageId = encodeURIComponent(location.pathname.split('/').pop());
  const showError = (m) => { $('cb-error').textContent = m || ''; $('cb-error').hidden = !m; };
  const post = async (path, body) => {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  };

  document.querySelectorAll('.cb-tab').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('.cb-tab').forEach((t) => t.classList.toggle('active', t === tab));
    document.querySelectorAll('.cb-pane').forEach((p) => p.classList.toggle('active', p.dataset.pane === tab.dataset.m));
    showError('');
  }));

  async function complete(method, extra) {
    showError('');
    try {
      const { redirect } = await post(`/api/mock/hosted-page/${pageId}/complete`, { method, ...extra });
      window.location.assign(redirect);
    } catch (err) {
      showError(err.message);
    }
  }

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
      window.location.assign(redirect);
    } catch (err) { showError(err.message); }
  });
})();
