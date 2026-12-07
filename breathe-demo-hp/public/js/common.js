window.Demo = (() => {
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function api(path, options = {}) {
    const res = await fetch(path, {
      method: options.method || 'GET',
      headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: 'same-origin',
    });
    let data = null;
    try { data = await res.json(); } catch (_) { /* non-JSON error body */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.fields = data && data.fields;
      throw err;
    }
    return data;
  }

  async function loadConfig() {
    const cfg = await api('/api/config');
    const banner = document.createElement('div');
    banner.className = `demo-banner ${cfg.mode === 'mock' ? 'mock' : 'live'}`;
    banner.setAttribute('data-testid', 'demo-banner');
    banner.innerHTML = cfg.mode === 'mock'
      ? '<strong>DEMO &middot; MOCK MODE</strong><span>No Chargebee credentials configured. Billing calls are simulated locally; nothing is sent to Chargebee.</span>'
      : `<strong>DEMO &middot; LIVE CHARGEBEE</strong><span>Connected to site <span class="pill">${esc(cfg.site)}</span> via the backend.</span>`;
    document.body.prepend(banner);
    document.body.style.paddingTop = `${banner.offsetHeight}px`;
    document.documentElement.style.setProperty('--banner-h', `${banner.offsetHeight}px`);
    return cfg;
  }

  function renderTrace(container, trace) {
    if (!trace || !trace.length) { container.hidden = true; return; }
    container.hidden = false;
    const items = trace.map((t) =>
      `<li><span class="${t.status === 'ok' ? 'ok' : 'err'}">${t.status === 'ok' ? 'OK ' : 'ERR'}</span> ${esc(t.method)} ${esc(t.endpoint)}` +
      `${t.mock ? '<span class="tag">simulated</span>' : ''}${t.error ? ` &mdash; ${esc(t.error)}` : ''}</li>`).join('');
    container.innerHTML = `<summary>Chargebee API calls made by the backend (${trace.length})</summary><ol>${items}</ol>`;
  }

  const formatMoney = (minor, currency) =>
    new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(minor / 100);
  const formatDate = (unix) =>
    new Date(unix * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  return { api, esc, loadConfig, renderTrace, formatMoney, formatDate };
})();
