(async () => {
  const cfg = await Demo.loadConfig();
  const form = document.getElementById('signup-form');
  const btn = document.getElementById('submit-btn');
  const errorBox = document.getElementById('form-error');
  const termsLabel = document.getElementById('terms-label');
  const employees = document.getElementById('numberOfEmployees');

  Object.entries(cfg.employeeBands).forEach(([value, label]) => employees.add(new Option(label, value)));
  btn.textContent = `Start your ${cfg.trialDays}-day free trial`;
  if (new URLSearchParams(location.search).get('checkout') === 'cancelled') {
    errorBox.textContent = 'Checkout was cancelled, so your trial has not started and nothing has been charged. Pick a plan and try again.';
    errorBox.hidden = false;
  }

  const planList = document.getElementById('plan-list');
  const planNote = document.getElementById('plan-note');
  const planState = { period: 'month', itemPriceId: null, touched: false };
  const catalog = cfg.catalog;
  const recommended = (maxEmployees) => {
    const n = Number(maxEmployees);
    const idx = n <= 10 ? 0 : n <= 20 ? 1 : n <= 50 ? 2 : n <= 100 ? 3 : n <= 150 ? 4 : 5;
    return catalog.plans[idx];
  };
  const selectPlan = (plan) => {
    planState.itemPriceId = plan.prices[planState.period].itemPriceId;
    renderPlans();
  };
  function renderPlans() {
    planList.innerHTML = '';
    catalog.plans.forEach((plan) => {
      const price = plan.prices[planState.period];
      const selected = price.itemPriceId === planState.itemPriceId;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `plan-card${selected ? ' selected' : ''}`;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', String(selected));
      card.dataset.testid = `plan-${plan.id}`;
      card.dataset.itemPriceId = price.itemPriceId;
      const suffix = planState.period === 'month' ? 'month' : 'year';
      card.innerHTML = `<span class="plan-name">${plan.name}</span><span class="plan-desc">${plan.employeeBand} employees</span>` +
        `<span class="plan-price">${Demo.formatMoney(price.priceMinor, catalog.currency)}<small> / ${suffix}</small></span>`;
      card.addEventListener('click', () => { planState.touched = true; planState.itemPriceId = price.itemPriceId; setInvalid('itemPriceId', false); renderPlans(); });
      planList.appendChild(card);
    });
    planNote.textContent = `Prices exclude VAT. Your ${cfg.trialDays}-day free trial starts on whichever plan you pick; you can change plan later.`;
  }
  document.querySelectorAll('.period-btn').forEach((btn) => btn.addEventListener('click', () => {
    const current = catalog.plans.find((p) => p.prices[planState.period].itemPriceId === planState.itemPriceId);
    planState.period = btn.dataset.period;
    document.querySelectorAll('.period-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-checked', String(b === btn));
    });
    if (current) planState.itemPriceId = current.prices[planState.period].itemPriceId;
    renderPlans();
  }));
  planState.itemPriceId = (catalog.plans.find((p) => Object.values(p.prices).some((x) => x.itemPriceId === cfg.defaultItemPriceId)) || catalog.plans[0]).prices.month.itemPriceId;
  renderPlans();
  employees.addEventListener('change', () => { if (!planState.touched && employees.value) selectPlan(recommended(employees.value)); });

  const group = (name) => form.querySelector(`[data-field="${name}"]`);
  const setInvalid = (name, bad, message) => {
    const g = group(name);
    if (!g) return;
    g.classList.toggle('invalid', bad);
    if (bad && message) g.querySelector('.form-error').textContent = message;
  };

  form.elements.terms.addEventListener('change', () => termsLabel.classList.toggle('invalid', !form.elements.terms.checked));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;

    const termsOk = form.elements.terms.checked;
    termsLabel.classList.toggle('invalid', !termsOk);
    if (!termsOk) { form.elements.terms.focus(); return; }

    btn.disabled = true;
    btn.textContent = 'Taking you to Chargebee…';
    try {
      const body = { itemPriceId: planState.itemPriceId, terms: termsOk };
      const result = await Demo.api('/api/signup', { method: 'POST', body });
      window.location.assign(result.url);
    } catch (err) {
      if (err.fields) Object.entries(err.fields).forEach(([n, m]) => n === 'terms' ? termsLabel.classList.add('invalid') : setInvalid(n, true, m));
      errorBox.textContent = err.message;
      errorBox.hidden = false;
      btn.disabled = false;
      btn.textContent = `Start your ${cfg.trialDays}-day free trial`;
    }
  });
})();
