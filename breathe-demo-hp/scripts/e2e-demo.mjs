// Drives sign-up (plan picker) -> redirect to the Chargebee hosted checkout (simulated in mock mode) -> return -> thank-you in a real browser and checks the outcome.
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
async function type(selector, text) {
  const el = page.locator(selector);
  await click(el);
  await el.pressSequentially(text, { delay: 25 });
}

async function signUp(n, planId = 'breathe-core-pro', period = 'month') {
  await page.goto(`${BASE}/en-gb/sign-up`);
  await page.waitForSelector('#signup-form');
  await page.waitForSelector('.plan-col');
  await pause(600);
  await shot(`${n}-01-landing`);
  for (const gone of ['#firstName', '#lastName', '#email', '#name', '#contactNumber', '#referredBy', '#password', '#numberOfEmployees']) {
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
  await click(page.locator('#submit-btn'));
  await page.waitForURL('**/mock-chargebee/pages/*');
  assert.ok(await page.locator('[data-testid="mock-notice"]').isVisible(), 'mock hosted page should be labelled simulated');
  await page.waitForSelector('[data-testid="checkout-summary"]:not([hidden])');
  const summary = await page.locator('[data-testid="checkout-summary"]').innerText();
  const expected = { 'breathe-core-pro': ['Pro', '£175.00 / month'], 'breathe-core-micro': ['Micro', '£245.00 / year'], 'breathe-core-plus': ['Plus', '£579.00 / month'] }[planId];
  assert.ok(summary.includes(expected[0]) && summary.includes(expected[1]), `checkout should show ${expected.join(' ')}, got: ${summary}`);
  assert.ok(summary.includes('£0.00'), 'nothing due today');
  await pause(500);
  await shot(`${n}-05-chargebee-checkout`);
}

async function subscribeOnCheckout(n) {
  const email = `priya.shah+${Date.now()}@example.co.uk`;
  await type('#cb-email', email);
  await type('#cb-first', 'Priya');
  await type('#cb-last', 'Shah');
  await type('#cb-bfirst', 'Priya');
  await type('#cb-blast', 'Shah');
  await type('#cb-addr1', '1 High Street');
  await type('#cb-city', 'Leeds');
  await type('#cb-state', 'West Yorkshire');
  await click(page.locator('[data-testid="subscribe-btn"]'));
  await page.waitForURL('**/account/thank-you');
  await page.waitForSelector('[data-testid="thank-you"]:not([hidden])');
  await pause(600);
  assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
  assert.match(await page.locator('[data-testid="hp-state"]').innerText(), /acknowledged/i);
  assert.match(await page.locator('[data-testid="pm-label"]').innerText(), /none yet/i);
  assert.match(await page.locator('[data-testid="customer-id"]').innerText(), /^[A-Za-z0-9_]+$/);
  assert.equal(await page.locator('[data-testid="cust-email"]').innerText(), email, 'thank-you shows the email Chargebee collected');
  assert.equal(await page.locator('[data-testid="cust-name"]').innerText(), 'Priya Shah', 'thank-you shows the name Chargebee collected');
  await shot(`${n}-05-trial-started`);
}

async function goToPaymentMethodPage() {
  await click(page.locator('[data-testid="retry-btn"]'));
  await page.waitForURL('**/mock-chargebee/pages/*');
  await pause(400);
}

async function expectThankYou(pattern) {
  await page.waitForURL('**/account/thank-you');
  await page.waitForSelector('[data-testid="thank-you"]:not([hidden])');
  await pause(600);
  assert.match(await page.locator('[data-testid="pm-label"]').innerText(), pattern);
  assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
}

async function noCard() {
  assert.ok(await page.locator('[data-testid="retry-btn"]').isVisible(), 'offers to add a payment method');
}

async function addCard() {
  await goToPaymentMethodPage();
  await shot('card-payment-method-page');
  await type('#cb-name', 'Priya Shah');
  await type('#cb-number', '4000000000000002');
  await type('#cb-expiry', '1230');
  await type('#cb-cvc', '123');
  await click(page.locator('#cb-save-card'));
  await page.waitForSelector('#cb-error:not([hidden])');
  await shot('card-declined');
  await pause(700);
  await page.fill('#cb-number', '');
  await type('#cb-number', '4242424242424242');
  await click(page.locator('#cb-save-card'));
  await expectThankYou(/visa ending 4242/i);
}

async function addDirectDebit() {
  await goToPaymentMethodPage();
  await click(page.locator('.cb-tab[data-m="direct_debit"]'));
  await type('#cb-holder', 'Priya Shah');
  await type('#cb-sort', '108800');
  await type('#cb-account', '00012345');
  await click(page.locator('#cb-mandate'));
  await shot('direct-debit-filled');
  await click(page.locator('#cb-save-dd'));
  await expectThankYou(/direct debit ending 2345/i);
}

async function addApplePay() {
  await goToPaymentMethodPage();
  await click(page.locator('.cb-tab[data-m="apple_pay"]'));
  await click(page.locator('[data-testid="apple-pay-button"]'));
  await expectThankYou(/apple pay/i);
}

async function cancelOnHostedPage() {
  await click(page.locator('#cb-cancel'));
  await page.waitForURL('**/en-gb/sign-up?checkout=cancelled');
  await page.waitForSelector('#form-error:not([hidden])');
  assert.match(await page.locator('#form-error').innerText(), /cancelled/i);
  await pause(500);
  await shot('cancelled-back-on-signup');
}

const scenarios = [
  ['card', addCard, 'breathe-core-pro', 'month'],
  ['direct-debit', addDirectDebit, 'breathe-core-micro', 'year'],
  ['apple-pay', addApplePay, 'breathe-core-plus', 'month'],
  ['trial-no-card', noCard, 'breathe-core-pro', 'month'],
  ['cancelled', cancelOnHostedPage, 'breathe-core-pro', 'month'],
];
for (const [name, run, planId, period] of scenarios) {
  console.log(`> scenario: ${name} (${planId}, ${period})`);
  await signUp(name, planId, period);
  if (name !== 'cancelled') await subscribeOnCheckout(name);
  await run();
  await pause(900);
  if (name !== 'cancelled') {
    assert.equal(await page.locator('[data-testid="referral"]').count(), 0, 'the hosted checkout does not collect a referral code');
    await shot(`${name}-final`);
  }
  console.log(`  ok: ${name}`);
}

const video = page.video();
await context.close();
if (video && RECORD_DIR) console.log('video:', await video.path());
await browser.close();
console.log('ALL SCENARIOS PASSED');
