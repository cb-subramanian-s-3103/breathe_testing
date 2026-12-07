// Drives sign-up -> payment page (embedded payment component, simulated in mock mode) in a real browser and checks the outcome.
// Usage: BASE_URL=http://localhost:3000 node scripts/e2e-demo.mjs   (set RECORD_DIR to capture video, SHOTS_DIR for screenshots)
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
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
  // Empty submit shows validation like the real form.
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
  await page.selectOption('#howHeard', 'Search Engine');
  if (referral) await type('#referredBy', referral);
  await click(page.locator('#terms'));
  await shot(`${n}-03-signup-filled`);
  await click(page.locator('#submit-btn'));
  await page.waitForURL('**/account/setup_payment');
  await page.waitForSelector('[data-testid="payment-component"] *');
  await pause(800);
  assert.match(await page.locator('[data-testid="customer-id"]').innerText(), /^cus_|^[A-Za-z0-9_]+$/);
  assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
  const planText = await page.locator('#plan-kv').innerText();
  const expected = { 'breathe-core-pro': ['Pro', '£175.00 / month'], 'breathe-core-micro': ['Micro', '£245.00 / year'], 'breathe-core-plus': ['Plus', '£579.00 / month'] }[planId];
  assert.ok(planText.includes(expected[0]) && planText.includes(expected[1]), `purchase page should show ${expected.join(' ')}, got: ${planText}`);
  if (referral) assert.equal(await page.locator('[data-testid="referral"]').innerText(), referral);
  assert.ok(await page.locator('[data-testid="demo-banner"]').isVisible(), 'demo banner should be visible');
  await shot(`${n}-04-purchase-initial`);
}

async function addCard() {
  await page.locator('.mpc-tab[data-m="card"]').click();
  await type('#mpc-cardholder', 'Priya Shah');
  await type('#mpc-cardnumber', '4000000000000002');
  await type('#mpc-expiry', '1230');
  await type('#mpc-cvc', '123');
  await click(page.locator('#save-btn'));
  await page.waitForSelector('#pay-error:not([hidden])');
  await shot('card-declined');
  await pause(700);
  await page.fill('#mpc-cardnumber', '');
  await type('#mpc-cardnumber', '4242424242424242');
  await shot('card-filled');
  await click(page.locator('#save-btn'));
  await page.waitForSelector('[data-testid="success-card"]:not([hidden])');
  assert.match(await page.locator('[data-testid="pm-label"]').innerText(), /visa ending 4242/i);
}

async function addDirectDebit() {
  await click(page.locator('.mpc-tab[data-m="direct_debit"]'));
  await click(page.locator('#save-btn'));
  await pause(400);
  await shot('direct-debit-validation');
  await type('#mpc-holder', 'Priya Shah');
  await type('#mpc-sort', '108800');
  await type('#mpc-account', '00012345');
  await click(page.locator('#mpc-mandate'));
  await shot('direct-debit-filled');
  await click(page.locator('#save-btn'));
  await page.waitForSelector('[data-testid="success-card"]:not([hidden])');
  assert.match(await page.locator('[data-testid="pm-label"]').innerText(), /direct debit ending 2345/i);
}

async function addApplePay() {
  await click(page.locator('.mpc-tab[data-m="apple_pay"]'));
  await shot('apple-pay-tab');
  await click(page.locator('[data-testid="apple-pay-button"]'));
  await pause(700);
  await shot('apple-pay-sheet');
  await click(page.getByRole('button', { name: 'Confirm' }));
  await page.waitForSelector('[data-testid="success-card"]:not([hidden])');
  assert.match(await page.locator('[data-testid="pm-label"]').innerText(), /apple pay/i);
}

const scenarios = [['card', addCard, 'breathe-core-pro', 'month', 'FRIEND-2026'], ['direct-debit', addDirectDebit, 'breathe-core-micro', 'year', ''], ['apple-pay', addApplePay, 'breathe-core-plus', 'month', '']];
for (const [name, run, planId, period, referral] of scenarios) {
  console.log(`> scenario: ${name} (${planId}, ${period})`);
  await signUp(name, planId, period, referral);
  await run();
  await pause(900);
  await shot(`${name}-success`);
  await page.locator('#trace').scrollIntoViewIfNeeded();
  await pause(900);
  console.log(`  ok: ${name}`);
}

const video = page.video();
await context.close();
if (video && RECORD_DIR) console.log('video:', await video.path());
await browser.close();
console.log('ALL SCENARIOS PASSED');
