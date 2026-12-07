(async () => {
  const cfg = await Demo.loadConfig();
  const catalog = cfg.catalog;
  const form = document.getElementById('signup-form');
  const btn = document.getElementById('submit-btn');
  const errorBox = document.getElementById('form-error');
  const termsLabel = document.getElementById('terms-label');
  const grid = document.getElementById('plan-grid');
  const summary = document.getElementById('selection-summary');
  const e = Demo.esc;

  const gbp = (minor) => {
    const whole = minor % 100 === 0;
    return new Intl.NumberFormat('en-GB', {
      style: 'currency', currency: catalog.currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2,
    }).format(minor / 100);
  };
  const employees = (band) => `${band.replace('-', '–')} employees`;
  const hrUsers = (v) => (v === 'unlimited' ? 'Unlimited HR users' : `${v} HR user${v === '1' ? '' : 's'} included`);

  document.getElementById('trial-days').textContent = cfg.trialDays;
  btn.textContent = 'Start trial';

  const state = {
    period: 'month',
    planId: catalog.featuredPlanId || (catalog.plans.find((p) => Object.values(p.prices).some((x) => x.itemPriceId === cfg.defaultItemPriceId)) || catalog.plans[0]).id,
  };
  const planById = (id) => catalog.plans.find((p) => p.id === id);
  const current = () => planById(state.planId);

  const coreCount = catalog.coreFeatures.length;
  document.getElementById('core-summary').textContent = `Core suite on every plan: ${coreCount} features (show list)`;
  document.getElementById('core-items').innerHTML = catalog.coreFeatures.map((f) => `<li>${e(f)}</li>`).join('');

  const saveRange = catalog.plans.map((p) => {
    const yearly = p.prices.year.priceMinor;
    const monthly12 = p.prices.month.priceMinor * 12;
    return Math.round(((monthly12 - yearly) / monthly12) * 100);
  });
  document.getElementById('save-hint').textContent = `save up to ${Math.max(...saveRange)}%`;

  const check = '<span class="tick" aria-label="Included">&#10003;</span>';
  const dash = '<span class="dash" aria-label="Not included">&ndash;</span>';

  function renderPlans() {
    grid.querySelectorAll('.plan-col').forEach((n) => n.remove());
    catalog.plans.forEach((plan) => {
      const price = plan.prices[state.period];
      const selected = plan.id === state.planId;
      const featured = plan.id === catalog.featuredPlanId;
      let priceNote;
      if (state.period === 'month') {
        priceNote = 'per month, excl. VAT';
      } else {
        const saving = plan.prices.month.priceMinor * 12 - price.priceMinor;
        priceNote = `per year, excl. VAT<br><small>${gbp(Math.round(price.priceMinor / 12))}/month equivalent, save ${gbp(saving)}</small>`;
      }

      const rows = [];
      rows.push(`<div class="row hr-users">${e(hrUsers(plan.includedHrUsers))}</div>`);
      rows.push(`<div class="row">${check}<span>Core suite (${coreCount} features)</span></div>`);
      catalog.extraFeatures.forEach((f) => {
        const on = f.plans.includes(plan.id);
        rows.push(`<div class="row${on ? '' : ' off'}">${on ? check : dash}<span>${e(f.name)}</span></div>`);
      });
      rows.push('<div class="row addon-head">Optional add-ons, per month</div>');
      catalog.addons.forEach((a) => {
        const p = a.prices[plan.id];
        rows.push(`<div class="row addon${p == null ? ' off' : ''}"><span>${e(a.name)}</span><span class="addon-price">${p == null ? dash : gbp(p)}</span></div>`);
      });

      const col = document.createElement('label');
      col.className = `plan-col${selected ? ' selected' : ''}${featured ? ' featured' : ''}`;
      col.dataset.testid = `plan-${plan.id}`;
      col.dataset.itemPriceId = price.itemPriceId;
      col.innerHTML =
        `<div class="plan-top"><input type="radio" name="plan" value="${e(plan.id)}" data-testid="radio-${e(plan.id)}"${selected ? ' checked' : ''}>` +
        `<span class="plan-name">${e(plan.name)}</span>${featured ? '<span class="badge">Most popular</span>' : ''}</div>` +
        `<div class="plan-band">${e(employees(plan.employeeBand))}</div>` +
        `<div class="plan-price"><span class="amount" data-testid="price-${e(plan.id)}">${gbp(price.priceMinor)}</span></div>` +
        `<div class="plan-price-note">${priceNote}</div>` +
        `<div class="plan-trial">${cfg.trialDays}-day free trial</div>` +
        rows.join('');
      col.querySelector('input').addEventListener('change', () => { state.planId = plan.id; refresh(); });
      grid.appendChild(col);
    });
    grid.style.setProperty('--plan-rows', String(4 + 1 + 1 + catalog.extraFeatures.length + 1 + catalog.addons.length + 1));
  }

  function renderSummary() {
    const plan = current();
    const price = plan.prices[state.period];
    const unit = state.period === 'month' ? 'month' : 'year';
    summary.innerHTML = `<strong>${e(plan.name)}</strong> <span>${e(employees(plan.employeeBand))}, ${state.period === 'month' ? 'monthly' : 'annual'}: ${gbp(price.priceMinor)} / ${unit} excl. VAT after a ${cfg.trialDays}-day free trial</span>`;
  }

  function refresh() {
    renderPlans();
    renderSummary();
    document.getElementById('plan-note').textContent =
      `Prices exclude VAT. Add-ons are optional, billed monthly, and are not part of this checkout. Your ${cfg.trialDays}-day free trial starts on the plan you pick, and you can change plan later.`;
  }

  document.querySelectorAll('.period-btn').forEach((b) => b.addEventListener('click', () => {
    state.period = b.dataset.period;
    document.querySelectorAll('.period-btn').forEach((x) => {
      x.classList.toggle('active', x === b);
      x.setAttribute('aria-checked', String(x === b));
    });
    refresh();
  }));
  refresh();

  form.elements.terms.addEventListener('change', () => termsLabel.classList.toggle('invalid', !form.elements.terms.checked));

  const embed = document.getElementById('checkout-embed');
  const frame = document.getElementById('checkout-frame');
  const showCancelled = () => {
    errorBox.textContent = 'Checkout was cancelled, so your trial has not started and nothing has been charged. Pick a plan and try again.';
    errorBox.hidden = false;
  };
  if (new URLSearchParams(location.search).get('checkout') === 'cancelled') showCancelled();
  window.addEventListener('message', (ev) => {
    if (ev.origin !== location.origin || !ev.data || ev.data.source !== 'mock-chargebee' || ev.data.event !== 'cancelled') return;
    if (frame.contentWindow && ev.source !== frame.contentWindow) return;
    showCancelled();
  });
  document.getElementById('checkout-close').addEventListener('click', () => {
    embed.hidden = true;
    frame.src = 'about:blank';
    btn.disabled = false;
    btn.textContent = 'Start trial';
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;

    const termsOk = form.elements.terms.checked;
    termsLabel.classList.toggle('invalid', !termsOk);
    if (!termsOk) { form.elements.terms.focus(); return; }

    btn.disabled = true;
    btn.textContent = 'Opening checkout…';
    try {
      const body = { itemPriceId: current().prices[state.period].itemPriceId, terms: termsOk };
      const result = await Demo.api('/api/signup', { method: 'POST', body });
      const src = result.url.startsWith('/') ? `${result.url}${result.url.includes('?') ? '&' : '?'}embed=1` : result.url;
      frame.src = src;
      embed.hidden = false;
      embed.scrollIntoView({ behavior: 'smooth', block: 'start' });
      btn.textContent = 'Checkout open';
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.hidden = false;
      btn.disabled = false;
      btn.textContent = 'Start trial';
    }
  });
})();
