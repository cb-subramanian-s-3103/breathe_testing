/*
 * MOCK ONLY. Stand-in for Chargebee.js Payment Components, used when the backend runs without credentials.
 * It exposes the same surface the real library does (Chargebee.init -> components() -> create('payment') ->
 * mount / validate / confirm, onSuccess / onError callbacks) so checkout.js is identical in both modes.
 * Raw card/bank numbers stay in this page: only brand, last4 and expiry are sent to the (mock) backend.
 */
window.MockChargebee = (() => {
  const METHOD_LABELS = { card: 'Card', direct_debit: 'Direct debit', apple_pay: 'Apple Pay' };

  const digits = (s) => s.replace(/\D/g, '');
  const luhn = (num) => {
    let sum = 0;
    let alt = false;
    for (let i = num.length - 1; i >= 0; i -= 1) {
      let n = Number(num[i]);
      if (alt) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
      alt = !alt;
    }
    return num.length >= 12 && sum % 10 === 0;
  };
  const brandOf = (num) => (/^4/.test(num) ? 'visa' : /^(5[1-5]|2[2-7])/.test(num) ? 'mastercard' : /^3[47]/.test(num) ? 'american_express' : 'card');
  const ibanValid = (iban) => {
    const s = iban.replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
    const rearranged = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55);
    let rem = 0;
    for (const ch of rearranged) rem = (rem * 10 + Number(ch)) % 97;
    return rem === 1;
  };

  const css = `
  .mpc{font-family:system-ui,sans-serif;color:#232323}
  .mpc-tabs{display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap}
  .mpc-tab{flex:1 1 0;min-width:110px;border:1px solid #cfd6e0;border-radius:10px;background:#fff;padding:12px 10px;font:500 14px system-ui,sans-serif;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;color:#232323}
  .mpc-tab small{font-weight:300;font-size:11px;color:#586576}
  .mpc-tab[aria-selected=true]{border-color:#1370ed;box-shadow:0 0 0 2px rgba(19,112,237,.25);background:#f3f8ff}
  .mpc-field{margin-bottom:12px}
  .mpc-field label{display:block;font-size:13px;margin-bottom:4px;color:#334}
  .mpc input[type=checkbox]{accent-color:#1370ed}
  .mpc-field input{width:100%;height:42px;padding:0 12px;font:400 16px system-ui,sans-serif;border:1px solid #9aa6b5;border-radius:8px;outline:none;background:#fff}
  .mpc-field input:focus{border-color:#1370ed;box-shadow:0 0 0 2px rgba(19,112,237,.25)}
  .mpc-field.bad input{border-color:#ce1312}
  .mpc-field .err{display:none;color:#ce1312;font-size:12px;margin-top:3px}
  .mpc-field.bad .err{display:block}
  .mpc-row{display:flex;gap:12px}.mpc-row>*{flex:1}
  .mpc-msg{font-size:13px;margin:8px 0;padding:8px 10px;border-radius:8px}
  .mpc-msg.error{background:#fde8e8;color:#ce1312}
  .mpc-note{font-size:12px;color:#586576;line-height:1.45;margin:6px 0 10px}
  .mpc-wallet{width:100%;height:48px;border-radius:8px;border:0;background:#000;color:#fff;font:600 18px -apple-system,system-ui,sans-serif;cursor:pointer}
  .mpc-badge{margin-top:12px;font-size:11px;color:#8a6d00;background:#fff6d5;border-radius:8px;padding:5px 8px;display:inline-block}
  .mpc-check{display:flex;gap:8px;align-items:flex-start;font-size:13px;margin:6px 0 4px}
  .mpc-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2000;display:flex;align-items:center;justify-content:center;padding:16px}
  .mpc-modal{background:#fff;border-radius:14px;max-width:380px;width:100%;padding:22px;text-align:center;font-family:system-ui,sans-serif}
  .mpc-modal h3{margin:0 0 6px}.mpc-modal p{font-size:14px;color:#445;margin:6px 0 16px}
  .mpc-modal button{height:42px;border-radius:21px;border:0;padding:0 22px;font:500 15px system-ui,sans-serif;cursor:pointer;margin:0 4px}
  .mpc-modal .go{background:#1370ed;color:#fff}.mpc-modal .no{background:#eef1f5}
  `;

  function injectCss() {
    if (document.getElementById('mpc-css')) return;
    const style = document.createElement('style');
    style.id = 'mpc-css';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function modal(html, buttons) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'mpc-overlay';
      overlay.innerHTML = `<div class="mpc-modal">${html}<div>${buttons.map((b, i) => `<button class="${b.cls}" data-i="${i}">${b.label}</button>`).join('')}</div></div>`;
      overlay.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        overlay.remove();
        resolve(buttons[Number(b.dataset.i)].value);
      });
      document.body.appendChild(overlay);
    });
  }

  function field(id, label, attrs = '') {
    return `<div class="mpc-field" data-f="${id}"><label for="mpc-${id}">${label}</label><input id="mpc-${id}" ${attrs}><div class="err"></div></div>`;
  }

  function createPaymentComponent(options, callbacks = {}) {
    const intent = options.paymentIntent;
    const allowed = (options.paymentMethods && options.paymentMethods.allowed) || ['card'];
    const sepa = intent.currency_code === 'EUR';
    let active = allowed[0];
    let root;

    const forms = {
      card: () => `
        ${field('cardholder', 'Name on card', 'autocomplete="cc-name"')}
        ${field('cardnumber', 'Card number', 'inputmode="numeric" autocomplete="cc-number" placeholder="1234 1234 1234 1234"')}
        <div class="mpc-row">${field('expiry', 'Expiry', 'inputmode="numeric" autocomplete="cc-exp" placeholder="MM / YY"')}${field('cvc', 'CVC', 'inputmode="numeric" autocomplete="cc-csc" placeholder="123"')}</div>
        <p class="mpc-note">Test cards: 4242 4242 4242 4242 (succeeds), 4000 0000 0000 0002 (declined), 4000 0027 6000 3184 (3-D Secure challenge).</p>`,
      direct_debit: () => `
        ${field('holder', 'Account holder name', 'autocomplete="name"')}
        ${sepa
          ? field('iban', 'IBAN', 'placeholder="DE89 3704 0044 0532 0130 00"')
          : `<div class="mpc-row">${field('sort', 'Sort code', 'inputmode="numeric" placeholder="00-00-00"')}${field('account', 'Account number', 'inputmode="numeric" placeholder="12345678"')}</div>`}
        <label class="mpc-check"><input type="checkbox" id="mpc-mandate"> <span>I authorise Demo HR software to collect payments by ${sepa ? 'SEPA' : 'Bacs'} Direct Debit.</span></label>
        <div class="mpc-field" data-f="mandate"><div class="err">Please accept the Direct Debit mandate.</div></div>
        <p class="mpc-note">${sepa ? 'SEPA Direct Debit mandate' : 'Direct Debit Guarantee applies'}. Test values: ${sepa ? 'IBAN DE89 3704 0044 0532 0130 00' : 'sort code 108800, account 00012345'}.</p>`,
      apple_pay: () => `
        <p class="mpc-note">On a real site Apple Pay only appears on Safari / Apple devices with a verified domain. This simulates the wallet sheet.</p>
        <button type="button" class="mpc-wallet" id="mpc-wallet" data-testid="apple-pay-button">Apple Pay</button>`,
    };

    function render() {
      root.innerHTML = `
        <div class="mpc" data-testid="mock-payment-component">
          <div class="mpc-tabs" role="tablist">
            ${allowed.map((m) => `<button type="button" role="tab" class="mpc-tab" data-m="${m}" aria-selected="${m === active}">${METHOD_LABELS[m] || m}${m === 'direct_debit' ? `<small>${sepa ? 'SEPA' : 'Bacs'}</small>` : ''}</button>`).join('')}
          </div>
          <div class="mpc-body">${forms[active]()}</div>
          <div class="mpc-msg error" id="mpc-error" hidden></div>
          <span class="mpc-badge">Mock Payment Component (Chargebee.js not loaded)</span>
        </div>`;
      root.querySelectorAll('.mpc-tab').forEach((t) => t.addEventListener('click', () => {
        active = t.dataset.m;
        render();
        if (callbacks.onPaymentMethodChange) callbacks.onPaymentMethodChange(active);
      }));
      const wallet = root.querySelector('#mpc-wallet');
      if (wallet) wallet.addEventListener('click', () => confirm());
      const num = root.querySelector('#mpc-cardnumber');
      if (num) num.addEventListener('input', () => { num.value = digits(num.value).slice(0, 19).replace(/(.{4})/g, '$1 ').trim(); });
      const exp = root.querySelector('#mpc-expiry');
      if (exp) exp.addEventListener('input', () => { const d = digits(exp.value).slice(0, 4); exp.value = d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d; });
      const sort = root.querySelector('#mpc-sort');
      if (sort) sort.addEventListener('input', () => { sort.value = digits(sort.value).slice(0, 6).replace(/(\d{2})(?=\d)/g, '$1-'); });
    }

    const val = (id) => (root.querySelector(`#mpc-${id}`) || {}).value || '';
    const mark = (id, message) => {
      const f = root.querySelector(`[data-f="${id}"]`);
      if (!f) return;
      f.classList.toggle('bad', !!message);
      const e = f.querySelector('.err');
      if (e && message) e.textContent = message;
    };
    const showError = (message) => {
      const box = root.querySelector('#mpc-error');
      box.textContent = message;
      box.hidden = !message;
    };

    function readMethod() {
      if (active === 'card') {
        const num = digits(val('cardnumber'));
        const [mm, yy] = val('expiry').split('/').map((s) => digits(s));
        return { type: 'card', brand: brandOf(num), last4: num.slice(-4), expiryMonth: Number(mm), expiryYear: 2000 + Number(yy), pan: num };
      }
      if (active === 'direct_debit') {
        const acct = sepa ? val('iban').replace(/\s/g, '') : digits(val('account'));
        return { type: 'direct_debit', scheme: sepa ? 'sepa' : 'bacs', last4: acct.slice(-4) };
      }
      return { type: 'apple_pay', brand: 'visa', last4: '4242' };
    }

    async function validate() {
      if (active === 'apple_pay') return true;
      let ok = true;
      const check = (id, cond, msg) => { mark(id, cond ? null : msg); if (!cond) ok = false; };
      if (active === 'card') {
        const num = digits(val('cardnumber'));
        const [mm, yy] = val('expiry').split('/').map((s) => digits(s));
        const exp = new Date(2000 + Number(yy), Number(mm), 1);
        check('cardholder', val('cardholder').trim(), 'Enter the name on the card');
        check('cardnumber', luhn(num), 'Your card number is invalid');
        check('expiry', mm && yy && Number(mm) >= 1 && Number(mm) <= 12 && exp > new Date(), 'Your card has expired or the date is invalid');
        check('cvc', /^\d{3,4}$/.test(val('cvc')), 'Enter the security code');
      } else if (sepa) {
        check('holder', val('holder').trim(), 'Enter the account holder name');
        check('iban', ibanValid(val('iban')), 'Enter a valid IBAN');
        check('mandate', root.querySelector('#mpc-mandate').checked, 'Please accept the Direct Debit mandate.');
      } else {
        check('holder', val('holder').trim(), 'Enter the account holder name');
        check('sort', digits(val('sort')).length === 6, 'Sort code must be 6 digits');
        check('account', digits(val('account')).length === 8, 'Account number must be 8 digits');
        check('mandate', root.querySelector('#mpc-mandate').checked, 'Please accept the Direct Debit mandate.');
      }
      return ok;
    }

    async function confirm() {
      showError('');
      try {
        if (active === 'apple_pay') {
          const go = await modal('<h3>Apple Pay (simulated)</h3><p>Demo HR software &middot; Visa &bull;&bull;&bull;&bull; 4242<br>Double-click the side button to confirm.</p>',
            [{ label: 'Cancel', cls: 'no', value: false }, { label: 'Confirm', cls: 'go', value: true }]);
          if (!go) throw Object.assign(new Error('Apple Pay was cancelled.'), { code: 'cancelled' });
        } else if (!(await validate())) {
          return;
        }
        const method = readMethod();
        if (method.pan === '4000000000000002') throw Object.assign(new Error('Your card was declined.'), { code: 'card_declined' });
        if (method.pan === '4000002760003184') {
          const ok = await modal('<h3>3-D Secure (simulated)</h3><p>Your bank needs to verify this payment method.</p>',
            [{ label: 'Fail', cls: 'no', value: false }, { label: 'Complete authentication', cls: 'go', value: true }]);
          if (!ok) throw Object.assign(new Error('3-D Secure authentication failed.'), { code: 'authentication_failed' });
        }
        const { pan, ...safe } = method;
        const authorised = await Demo.api('/api/mock/authorize', { method: 'POST', body: { paymentIntentId: intent.id, method: safe } });
        if (callbacks.onSuccess) await callbacks.onSuccess(authorised, { mock: true });
      } catch (error) {
        const handled = callbacks.onError ? callbacks.onError(error) : undefined;
        if (handled !== false) showError(error.message);
      }
    }

    return {
      async mount(target) {
        injectCss();
        root = typeof target === 'string' ? document.querySelector(target) : target;
        render();
        root.addEventListener('input', (e) => { const f = e.target.closest('.mpc-field'); if (f) f.classList.remove('bad'); });
        root.addEventListener('change', (e) => { if (e.target.id === 'mpc-mandate') mark('mandate', null); });
        if (callbacks.onPaymentMethodChange) callbacks.onPaymentMethodChange(active);
        return true;
      },
      validate,
      confirm,
      update() {},
      close() { if (root) root.innerHTML = ''; if (callbacks.onClose) callbacks.onClose(); },
    };
  }

  return {
    init() {
      return {
        components() {
          return { create: (type, options, callbacks) => createPaymentComponent(options, callbacks) };
        },
      };
    },
  };
})();
