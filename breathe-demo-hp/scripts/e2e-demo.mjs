// Drives the landing page -> Chargebee hosted checkout (simulated in mock mode; it stays on Chargebee's confirmation page) -> the separate payment demo page -> Chargebee's add-payment-method page, in a real browser.
// Usage: BASE_URL=http://localhost:8080 node scripts/e2e-demo.mjs   (set RECORD_DIR to capture video, SHOTS_DIR for screenshots)
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const CHROME = process.env.CHROME_PATH || '/usr/local/bin/google-chrome';
const RECORD_DIR = process.env.RECORD_DIR;
const SHOTS = process.env.SHOTS_DIR;
const size = { width: 1280, height: 860 };
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const context = await browser.newContext({
  viewport: size,
  ...(RECORD_DIR ? { recordVideo: { dir: RECORD_DIR, size } } : {}),
});
await context.addInitScript(() => {
  window.addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('div');
    dot.style.cssText = 'position:fixed;z-index:2147483647;width:18px;height:18px;border-radius:50%;background:rgba(255,40,40,.55);border:2px solid #fff;box-shadow:0 0 4px #000;pointer-events:none;left:-50px;top:-50px;transform:translate(-50%,-50%)';
    document.body.appendChild(dot);
    document.addEventListener('mousemove', (e) => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; }, true);
  });
});
const page = await context.newPage();
const pause = (ms = 500) => page.waitForTimeout(ms);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

async function click(locator) {
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  await pause(150);
  await locator.click();
}
async function type(selector, text, scope = page) {
  const el = scope.locator(selector);
  await click(el);
  await el.pressSequentially(text, { delay: 25 });
}

async function signUp(n, planId = 'breathe-core-pro', period = 'month') {
  await page.goto(`${BASE}/en-gb/sign-up`);
  await page.waitForSelector('#signup-form');
  await page.waitForSelector('.plan-col');
  await pause(600);
  await shot(`${n}-01-landing`);
  for (const gone of ['#firstName', '#lastName', '#email', '#name', '#contactNumber', '#password', '#numberOfEmployees']) {
    assert.equal(await page.locator(gone).count(), 0, `first screen must not ask for ${gone}`);
  }
  assert.equal(await page.locator('.plan-col').count(), 6, 'one column per plan');
  assert.equal(await page.locator('.plan-col input[type="radio"]').count(), 6, 'one radio per plan');
  assert.equal(await page.locator('.plan-col input[type="radio"]:checked').count(), 1, 'exactly one plan is pre-selected');
  assert.ok(await page.locator('[data-testid="plan-breathe-core-regular"].selected').count(), 'Regular is pre-selected');
  assert.ok(await page.locator('[data-testid="demo-banner"]').isVisible(), 'banner is visible');
  const colText = await page.locator('[data-testid="plan-breathe-core-pro"]').innerText();
  for (const needle of ['Demo HR Pro', '51–100 employees', '£175', '5 HR users included', 'Time logs', 'Burnout monitor', 'Rota, Time & Attendance', '£57']) {
    assert.ok(colText.includes(needle), `plan column should show "${needle}", got: ${colText}`);
  }
  assert.ok((await page.locator('[data-testid="plan-breathe-core-micro"]').innerText()).includes('1 HR user included'));
  assert.ok((await page.locator('[data-testid="plan-breathe-core-premium"]').innerText()).includes('Unlimited HR users'));
  assert.ok(await page.locator('[data-testid="plan-breathe-core-micro"] .row.off').count() > 0, 'Micro lacks some features');
  await click(page.locator('.period-btn[data-period="year"]'));
  assert.ok((await page.locator('[data-testid="plan-breathe-core-pro"]').innerText()).includes('£1,790'), 'annual price shown');
  await shot(`${n}-02-landing-annual`);
  await click(page.locator('.period-btn[data-period="month"]'));
  assert.ok((await page.locator('[data-testid="plan-breathe-core-pro"]').innerText()).includes('£175'), 'monthly price shown again');
  await click(page.locator('#submit-btn'));
  await pause(400);
  assert.equal(await page.locator('.terms.invalid').count() > 0, true, 'terms confirmation is required');
  await shot(`${n}-03-landing-validation`);
  if (period === 'year') await click(page.locator('.period-btn[data-period="year"]'));
  await click(page.locator(`[data-testid="plan-${planId}"] input[type="radio"]`));
  assert.equal(await page.locator('.plan-col input[type="radio"]:checked').count(), 1);
  assert.ok((await page.locator('[data-testid="selection-summary"]').innerText()).includes(`Demo HR ${planId.replace('breathe-core-', '').replace(/^./, (c) => c.toUpperCase())}`));
  await click(page.locator('#terms'));
  await shot(`${n}-04-landing-selected`);
  await page.evaluate(() => { window.__noNavigation = true; });
  const here = page.url();
  await click(page.locator('#submit-btn'));
  await page.waitForSelector('[data-testid="checkout-frame"]');
  const checkout = checkoutFrame();
  await checkout.locator('[data-testid="checkout-form"]').waitFor();
  assert.match(await page.locator('[data-testid="checkout-frame"]').getAttribute('src'), /\/mock-chargebee\/pages\//, 'the iframe is the simulated hosted checkout');
  assert.equal(page.url(), here, 'the plan page does not navigate away');
  assert.equal(await page.evaluate(() => window.__noNavigation === true), true, 'no full navigation');
  assert.ok(await page.locator('#plan-grid').isVisible(), 'the plan grid stays on the page');
  assert.ok(await page.locator('[data-testid="demo-banner"]').isVisible(), 'the banner stays visible');
  await checkout.locator('[data-testid="checkout-summary"]').waitFor();
  const summary = await checkout.locator('[data-testid="checkout-summary"]').innerText();
  const expected = { 'breathe-core-pro': ['Pro', '£175.00 / month'], 'breathe-core-micro': ['Micro', '£245.00 / year'], 'breathe-core-plus': ['Plus', '£579.00 / month'] }[planId];
  assert.ok(summary.includes(expected[0]) && summary.includes(expected[1]), `checkout should show ${expected.join(' ')}, got: ${summary}`);
  assert.ok(summary.includes('£0.00'), 'nothing due today');
  await pause(500);
  await shot(`${n}-05-chargebee-checkout`);
}

const checkoutFrame = () => page.frameLocator('[data-testid="checkout-frame"]');

async function subscribeOnCheckout(n) {
  const email = `priya.shah+${Date.now()}@example.co.uk`;
  const checkout = checkoutFrame();
  await type('#cb-email', email, checkout);
  await type('#cb-first', 'Priya', checkout);
  await type('#cb-last', 'Shah', checkout);
  await type('#cb-bfirst', 'Priya', checkout);
  await type('#cb-blast', 'Shah', checkout);
  await type('#cb-addr1', '1 High Street', checkout);
  await type('#cb-city', 'Leeds', checkout);
  await type('#cb-state', 'West Yorkshire', checkout);
  await click(checkout.locator('[data-testid="subscribe-btn"]'));
  await stayedOnChargebee('Your free trial has started');
  await shot(`${n}-06-chargebee-confirmation`);
  await openPaymentDemo();
  await page.waitForSelector('[data-testid="payment-ready"]:not([hidden])');
  assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
  assert.equal(await page.locator('[data-testid="cust-email"]').innerText(), email, 'payment demo shows the email Chargebee collected');
  assert.equal(await page.locator('[data-testid="cust-name"]').innerText(), 'Priya Shah', 'payment demo shows the name Chargebee collected');
  assert.ok(await page.locator('[data-testid="no-sources"]').isVisible(), 'no payment method on file yet');
  await shot(`${n}-07-payment-demo`);
}

async function stayedOnChargebee(title) {
  const confirmation = checkoutFrame().locator('[data-testid="cb-confirmation"]');
  await confirmation.waitFor();
  assert.match(page.url(), /\/en-gb\/sign-up$/, 'the plan page stays open behind the checkout iframe');
  assert.ok((await confirmation.innerText()).includes(title));
  assert.ok(await page.locator('#plan-grid').isVisible(), 'the plan grid is still on the page');
  await pause(1200);
  assert.match(page.url(), /\/en-gb\/sign-up$/, 'the checkout iframe does not navigate the plan page');
}

async function openPaymentDemo() {
  await page.goto(`${BASE}/en-gb/sign-up`);
  await page.waitForSelector('.plan-col');
  await click(page.locator('[data-testid="nav-payment-demo"]'));
  await page.waitForURL('**/payment-demo');
  assert.ok(await page.locator('[data-testid="demo-banner"]').isVisible(), 'banner on the payment demo page');
  await page.waitForSelector('#loading', { state: 'hidden' });
  await pause(400);
}

const overlay = () => page.frameLocator('[data-testid="overlay-frame"]');

// The payment method page opens as an overlay on /payment-demo: the page behind it stays loaded (the marker survives)
// and nothing navigates away.
async function goToPaymentMethodPage() {
  await page.evaluate(() => { window.__noNavigation = true; });
  await click(page.locator('[data-testid="add-payment-btn"]'));
  await page.waitForSelector('[data-testid="mock-overlay"]');
  await overlay().locator('.cb-tabs').waitFor();
  assert.match(page.url(), /\/payment-demo$/, 'the overlay opens on the payment demo page');
  assert.ok(await page.locator('[data-testid="cust-email"]').isVisible(), 'the page stays visible behind the overlay');
  await pause(400);
}

async function expectSaved(pattern) {
  await page.waitForSelector('[data-testid="mock-overlay"]', { state: 'detached' });
  assert.equal(await page.evaluate(() => window.__noNavigation === true), true, 'no full navigation: the page was refreshed in place');
  assert.match(page.url(), /\/payment-demo$/);
  await page.waitForFunction((src) => new RegExp(src, 'i').test(document.querySelector('[data-testid="payment-sources"]').innerText), pattern.source);
  await shot('payment-saved-refreshed');
  assert.match(await page.locator('[data-testid="payment-sources"]').innerText(), pattern);
  assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
}

async function noCard() {
  assert.ok(await page.locator('[data-testid="add-payment-btn"]').isVisible(), 'offers to add a payment method');
  await goToPaymentMethodPage();
  await click(page.locator('[data-testid="overlay-close"]'));
  await page.waitForSelector('[data-testid="mock-overlay"]', { state: 'detached' });
  assert.equal(await page.evaluate(() => window.__noNavigation === true), true, 'closing the overlay does not navigate');
  assert.ok(await page.locator('[data-testid="no-sources"]').isVisible(), 'closing without saving leaves no payment method');
  assert.equal(await page.locator('[data-testid="add-payment-btn"]').isDisabled(), false, 'the button is usable again');
}

async function addCard() {
  await goToPaymentMethodPage();
  await shot('card-overlay-open');
  const f = overlay();
  await type('#cb-name', 'Priya Shah', f);
  await type('#cb-number', '4000000000000002', f);
  await type('#cb-expiry', '1230', f);
  await type('#cb-cvc', '123', f);
  await click(f.locator('#cb-save-card'));
  await f.locator('#cb-error:not([hidden])').waitFor();
  await shot('card-declined');
  await pause(700);
  await f.locator('#cb-number').fill('');
  await type('#cb-number', '4242424242424242', f);
  await click(f.locator('#cb-save-card'));
  await expectSaved(/visa ending 4242/i);
}

async function addDirectDebit() {
  await goToPaymentMethodPage();
  const f = overlay();
  await click(f.locator('.cb-tab[data-m="direct_debit"]'));
  await type('#cb-holder', 'Priya Shah', f);
  await type('#cb-sort', '108800', f);
  await type('#cb-account', '00012345', f);
  await click(f.locator('#cb-mandate'));
  await shot('direct-debit-filled');
  await click(f.locator('#cb-save-dd'));
  await expectSaved(/direct debit ending 2345/i);
}

async function addApplePay() {
  await goToPaymentMethodPage();
  const f = overlay();
  await click(f.locator('.cb-tab[data-m="apple_pay"]'));
  await click(f.locator('[data-testid="apple-pay-button"]'));
  await expectSaved(/apple pay/i);
}

async function cancelOnHostedPage() {
  const here = page.url();
  await click(checkoutFrame().locator('#cb-cancel'));
  await page.waitForSelector('#form-error:not([hidden])');
  assert.equal(page.url(), here, 'cancelling the checkout does not leave the plan page');
  assert.match(await page.locator('#form-error').innerText(), /cancelled/i);
  await pause(500);
  await shot('cancelled-back-on-signup');
  await openPaymentDemo();
  await page.waitForSelector('[data-testid="checkout-pending"]:not([hidden])');
  assert.equal(await page.locator('[data-testid="payment-ready"]').isVisible(), false, 'no customer for a cancelled checkout');
  assert.match(await page.locator('#pending-text').innerText(), /cancelled/i);
  await shot('payment-demo-checkout-pending');
}

async function beforeAnyCheckout() {
  await page.goto(`${BASE}/payment-demo`);
  await page.waitForSelector('[data-testid="no-checkout"]:not([hidden])');
  assert.ok(await page.locator('[data-testid="demo-banner"]').isVisible(), 'banner on the payment demo page');
  assert.equal(await page.locator('[data-testid="payment-ready"]').isVisible(), false);
  assert.equal(await page.locator('input').count(), 0, 'no customer id or email input');
  await shot('payment-demo-no-checkout');
  const attempt = await page.evaluate(async () => {
    const r = await fetch('/api/hosted-page', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerId: 'cus_attacker', email: 'x@example.com' }) });
    return r.status;
  });
  assert.equal(attempt, 409, 'creating a payment page without a completed checkout is refused');
}

const scenarios = [
  ['card', addCard, 'breathe-core-pro', 'month'],
  ['direct-debit', addDirectDebit, 'breathe-core-micro', 'year'],
  ['apple-pay', addApplePay, 'breathe-core-plus', 'month'],
  ['trial-no-card', noCard, 'breathe-core-pro', 'month'],
  ['cancelled', cancelOnHostedPage, 'breathe-core-pro', 'month'],
];
await beforeAnyCheckout();
for (const [name, run, planId, period] of scenarios) {
  console.log(`> scenario: ${name} (${planId}, ${period})`);
  await signUp(name, planId, period);
  if (name !== 'cancelled') await subscribeOnCheckout(name);
  await run();
  await pause(900);
  if (name !== 'cancelled') {
    await shot(`${name}-final`);
  }
  console.log(`  ok: ${name}`);
}

const video = page.video();
await context.close();
if (video && RECORD_DIR) console.log('video:', await video.path());
await browser.close();
console.log('ALL SCENARIOS PASSED');
