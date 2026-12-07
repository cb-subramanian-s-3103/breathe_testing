(async () => {
  const cfg = await Demo.loadConfig();
  const form = document.getElementById('signup-form');
  const btn = document.getElementById('submit-btn');
  const errorBox = document.getElementById('form-error');
  const termsLabel = document.getElementById('terms-label');
  const planList = document.getElementById('plan-list');
  const planNote = document.getElementById('plan-note');
  const catalog = cfg.catalog;
  const e = Demo.esc;
  const pro = catalog.plans.find((p) => p.id === 'breathe-core-pro') || catalog.plans[3] || catalog.plans[0];
  const state = { itemPriceId: pro.prices.month.itemPriceId };

  const money = (minor) => new Intl.NumberFormat('en-GB', {
    style: 'currency', currency: catalog.currency, minimumFractionDigits: 2,
  }).format(minor / 100);
  const displayName = (plan) => plan.name.replace(/^Demo HR/, 'Breathe HR');

  function renderPlans() {
    planList.innerHTML = '';
    catalog.plans.forEach((plan) => {
      const price = plan.prices.month;
      const selected = price.itemPriceId === state.itemPriceId;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `plan-card${selected ? ' selected' : ''}`;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', String(selected));
      card.dataset.testid = `plan-${plan.id}`;
      const label = displayName(plan);
      card.setAttribute('aria-label', `${label}, ${plan.employeeBand} employees, ${money(price.priceMinor)} per month`);
      const showName = plan.id !== 'breathe-core-micro' && plan.id !== 'breathe-core-starter';
      card.innerHTML = (showName ? `<span class="plan-name">${e(label)}</span>` : '') +
        `<span class="plan-desc">${e(plan.employeeBand)} employees</span>` +
        `<span class="plan-price">${money(price.priceMinor)} / month</span>`;
      card.addEventListener('click', () => { state.itemPriceId = price.itemPriceId; renderPlans(); });
      planList.appendChild(card);
    });
  }
  planNote.textContent = `Prices exclude VAT. Your ${cfg.trialDays}-day free trial starts on whichever plan you pick; you can change plan later.`;
  renderPlans();
  btn.textContent = `Start your ${cfg.trialDays}-day free trial`;

  const group = (name) => form.querySelector(`[data-field="${name}"]`);
  const setInvalid = (name, bad) => { const g = group(name); if (g) g.classList.toggle('invalid', bad); };
  const validators = {
    firstName: (v) => !!v.trim(),
    lastName: (v) => !!v.trim(),
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()),
    company: (v) => !!v.trim(),
    contactNumber: (v) => v.replace(/\D/g, '').length >= 7,
    password: (v) => v.length >= 8,
  };
  Object.keys(validators).forEach((name) => {
    const el = form.elements[name];
    el.addEventListener('input', () => { if (group(name).classList.contains('invalid')) setInvalid(name, !validators[name](el.value)); });
  });
  form.elements.terms.addEventListener('change', () => termsLabel.classList.toggle('invalid', !form.elements.terms.checked));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    let firstBad = null;
    Object.entries(validators).forEach(([name, check]) => {
      const bad = !check(form.elements[name].value);
      setInvalid(name, bad);
      if (bad && !firstBad) firstBad = form.elements[name];
    });
    const termsOk = form.elements.terms.checked;
    termsLabel.classList.toggle('invalid', !termsOk);
    if (!termsOk && !firstBad) firstBad = form.elements.terms;
    if (firstBad) { firstBad.focus(); return; }

    btn.disabled = true;
    btn.textContent = 'Starting your trial…';
    try {
      // The password never leaves the browser: it is not part of this body.
      const body = {
        firstName: form.firstName.value,
        lastName: form.lastName.value,
        email: form.email.value,
        company: form.company.value,
        phone: form.contactNumber.value,
        howHeard: form.howHeard.value,
        referredBy: form.referredBy.value,
        itemPriceId: state.itemPriceId,
        terms: true,
      };
      await Demo.api('/api/signup', { method: 'POST', body });
      window.location.assign('/payment-demo');
    } catch (err) {
      if (err.fields) Object.entries(err.fields).forEach(([name]) => setInvalid(name === 'phone' ? 'contactNumber' : name, true));
      errorBox.textContent = err.message;
      errorBox.hidden = false;
      btn.disabled = false;
      btn.textContent = `Start your ${cfg.trialDays}-day free trial`;
    }
  });
})();
