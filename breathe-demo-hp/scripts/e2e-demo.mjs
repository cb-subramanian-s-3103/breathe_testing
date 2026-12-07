// Drives sign-up -> redirect to hosted page (simulated in mock mode) -> return -> thank-you in a real browser and checks the outcome.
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

async function signUp(n, planId = 'breathe-core-pro', period = 'month', referral = '') {
  await page.goto(`${BASE}/en-gb/sign-up`);
  await page.waitForSelector('#signup-form');
  await pause(600);
  await shot(`${n}-01-signup-empty`);
  await click(page.locator('#submit-btn'));
  await pause(400);
  assert.ok(await page.locator('.form-group.invalid').count() > 0, 'validation errors should show');
  await shot(`${n}-02-signup-validation`);
  await type('#firstName', 'Priya');
  await type('#lastName', 'Shah');
  await type('#email', `priya.shah+${Date.now()}@example.co.uk`);
  await type('#name', 'Shah & Co Ltd');
  await page.selectOption('#numberOfEmployees', '20');
  if (period === 'year') await click(page.locator('.period-btn[data-period="year"]'));
  await click(page.locator(`[data-testid="plan-${planId}"]`));
  await type('#contactNumber', '07700 900123');
  await type('#password', 'Breathe2026x');
  await page.selectOption('#howHeard', 'Search Engine');
  if (referral) await type('#referredBy', referral);
  assert.equal(await page.locator('#referredBy').getAttribute('maxlength'), '50');
  await click(page.locator('#terms'));
  await shot(`${n}-03-signup-filled`);
  await click(page.locator('#submit-btn'));
  await page.waitForURL('**/account/setup_payment');
  await page.waitForSelector('[data-testid="customer-id"]');
  await pause(500);
  assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
  const planText = await page.locator('#plan-kv').innerText();
  const expected = { 'breathe-core-pro': ['Pro', '£175.00 / month'], 'breathe-core-micro': ['Micro', '£245.00 / year'], 'breathe-core-plus': ['Plus', '£579.00 / month'] }[planId];
  assert.ok(planText.includes(expected[0]) && planText.includes(expected[1]), `purchase page should show ${expected.join(' ')}, got: ${planText}`);
  await shot(`${n}-04-purchase`);
}

async function goToHostedPage() {
  await click(page.locator('[data-testid="add-payment-btn"]'));
  await page.waitForURL('**/mock-chargebee/pages/*');
  assert.ok(await page.locator('[data-testid="mock-notice"]').isVisible(), 'mock hosted page should be labelled simulated');
  await pause(500);
}

async function expectThankYou(pattern) {
  await page.waitForURL('**/account/thank-you');
  await page.waitForSelector('[data-testid="thank-you"]:not([hidden])');
  await pause(600);
  assert.match(await page.locator('[data-testid="pm-label"]').innerText(), pattern);
  assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
  assert.match(await page.locator('[data-testid="hp-state"]').innerText(), /succeeded/i);
}

async function addCard() {
  await goToHostedPage();
  await shot('card-hosted-page');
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
  assert.equal(await page.locator('[data-testid="referral"]').innerText(), 'FRIEND-2026');
}

async function addDirectDebit() {
  await goToHostedPage();
  await click(page.locator('.cb-tab[data-m="direct_debit"]'));
  await type('#cb-holder', 'Priya Shah');
  await type('#cb-sort', '108800');
  await type('#cb-account', '00012345');
  await click(page.locator('#cb-mandate'));
  await shot('direct-debit-filled');
  await click(page.locator('#cb-save-dd'));
  await expectThankYou(/direct debit ending 2345/i);
  assert.equal(await page.locator('[data-testid="referral"]').count(), 0, 'no referral row when none was entered');
}

async function addApplePay() {
  await goToHostedPage();
  await click(page.locator('.cb-tab[data-m="apple_pay"]'));
  await click(page.locator('[data-testid="apple-pay-button"]'));
  await expectThankYou(/apple pay/i);
}

async function cancelOnHostedPage() {
  await goToHostedPage();
  await click(page.locator('#cb-cancel'));
  await page.waitForURL('**/account/thank-you');
  await page.waitForSelector('[data-testid="thank-you"]:not([hidden])');
  await pause(500);
  assert.match(await page.locator('[data-testid="pm-label"]').innerText(), /none/i);
  assert.match(await page.locator('[data-testid="hp-state"]').innerText(), /cancelled/i);
  assert.ok(await page.locator('[data-testid="retry-btn"]').isVisible());
  assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
}

const scenarios = [
  ['card', addCard, 'breathe-core-pro', 'month', 'FRIEND-2026'],
  ['direct-debit', addDirectDebit, 'breathe-core-micro', 'year', ''],
  ['apple-pay', addApplePay, 'breathe-core-plus', 'month', ''],
  ['cancelled', cancelOnHostedPage, 'breathe-core-pro', 'month', ''],
];
for (const [name, run, planId, period, referral] of scenarios) {
  console.log(`> scenario: ${name} (${planId}, ${period})`);
  await signUp(name, planId, period, referral);
  await run();
  await pause(900);
  await shot(`${name}-thank-you`);
  console.log(`  ok: ${name}`);
}

const video = page.video();
await context.close();
if (video && RECORD_DIR) console.log('video:', await video.path());
await browser.close();
console.log('ALL SCENARIOS PASSED');
