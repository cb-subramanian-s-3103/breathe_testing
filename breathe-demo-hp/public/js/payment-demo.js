(async () => {
  const $ = (id) => document.getElementById(id);
  const cfg = await Demo.loadConfig();
  const e = Demo.esc;
  const titleCase = (t) => String(t || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const row = (k, v, attrs = '') => `<dt>${k}</dt><dd ${attrs}>${v}</dd>`;
  const label = (ps) => (ps.type === 'card' ? `${titleCase(ps.brand || 'card')} ending ${e(ps.last4)}`
    : ps.type === 'direct_debit' ? `Direct debit${ps.last4 ? ` ending ${e(ps.last4)}` : ''}`
    : ps.type === 'apple_pay' ? 'Apple Pay' : titleCase(ps.type));
  const sections = ['no-checkout', 'pending', 'ready'];
  const show = (name) => sections.forEach((s) => { $(s).hidden = s !== name; });

  // quiet: refresh in place (after the overlay closes) without hiding what is already on the page.
  async function load({ quiet = false } = {}) {
    if (!quiet) {
      $('loading').hidden = false;
      $('error').hidden = true;
      show(null);
    }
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

  $('refresh-btn').addEventListener('click', () => load());

  // The server creates the manage_payment_sources hosted page for the customer of the latest checkout; the browser
  // only receives the hosted page object and hands it to the overlay.
  async function createHostedPage() {
    const { hostedPage } = await Demo.api('/api/hosted-page', { method: 'POST', body: {} });
    return hostedPage;
  }

  let chargebeeLoading;
  function loadChargebeeJs() {
    chargebeeLoading ||= new Promise((resolve, reject) => {
      if (window.Chargebee) { resolve(window.Chargebee); return; }
      const tag = document.createElement('script');
      tag.src = 'https://js.chargebee.com/v2/chargebee.js';
      tag.async = true;
      tag.onload = () => resolve(window.Chargebee);
      tag.onerror = () => { chargebeeLoading = null; reject(new Error('Could not load Chargebee.js.')); };
      document.head.appendChild(tag);
    });
    return chargebeeLoading;
  }

  // Live: Chargebee.js modal (iframe on the site's domain) over this page.
  async function openLiveOverlay(callbacks) {
    const Chargebee = await loadChargebeeJs();
    Chargebee.init({ site: cfg.site, isItemsModel: true });
    const cbInstance = Chargebee.getInstance();
    cbInstance.openCheckout({
      hostedPage: createHostedPage,
      loaded: () => callbacks.loaded(),
      success: () => callbacks.success(),
      close: () => callbacks.close(),
      error: (err) => callbacks.error(err),
    });
  }

  // Mock: the same callbacks, with an in-page overlay around the simulated hosted page.
  async function openMockOverlay(callbacks) {
    const page = await createHostedPage();
    const wrap = document.createElement('div');
    wrap.className = 'mock-overlay';
    wrap.dataset.testid = 'mock-overlay';
    wrap.innerHTML = '<div class="mock-overlay-box" role="dialog" aria-modal="true" aria-label="Simulated Chargebee.js overlay">' +
      '<div class="mock-overlay-bar"><span>Simulated Chargebee.js overlay</span><button type="button" class="mock-overlay-close" aria-label="Close" data-testid="overlay-close">&times;</button></div>' +
      `<iframe title="Simulated Chargebee payment page" src="${e(page.url)}?embed=1" data-testid="overlay-frame"></iframe></div>`;
    document.body.appendChild(wrap);
    let finished = false;
    const finish = (kind) => {
      if (finished) return;
      finished = true;
      window.removeEventListener('message', onMessage);
      document.removeEventListener('keydown', onKey);
      wrap.remove();
      callbacks[kind]();
    };
    const onMessage = (ev) => {
      if (ev.origin !== location.origin || ev.source !== wrap.querySelector('iframe').contentWindow) return;
      if (ev.data && ev.data.source === 'mock-chargebee' && (ev.data.event === 'success' || ev.data.event === 'close')) finish(ev.data.event);
    };
    const onKey = (ev) => { if (ev.key === 'Escape') finish('close'); };
    window.addEventListener('message', onMessage);
    document.addEventListener('keydown', onKey);
    wrap.querySelector('.mock-overlay-close').addEventListener('click', () => finish('close'));
    wrap.querySelector('iframe').addEventListener('load', () => callbacks.loaded(), { once: true });
  }

  const btn = $('payment-btn');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Opening…';
    $('error').hidden = true;
    const reset = () => { btn.disabled = false; btn.textContent = 'Add a payment method'; };
    const callbacks = {
      loaded: () => { btn.textContent = 'Add a payment method'; },
      success: async () => { reset(); await load({ quiet: true }); },
      close: async () => { reset(); await load({ quiet: true }); },
      error: (err) => {
        reset();
        $('error').textContent = (err && err.message) || 'Could not open the payment method window.';
        $('error').hidden = false;
      },
    };
    try {
      await (cfg.mode === 'mock' ? openMockOverlay(callbacks) : openLiveOverlay(callbacks));
    } catch (err) {
      callbacks.error(err);
    }
  });
  await load();
})();
