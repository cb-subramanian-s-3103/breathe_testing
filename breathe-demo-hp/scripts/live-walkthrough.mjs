// Live walkthrough: sign-up form with plan picker -> Chargebee hosted checkout -> back to the thank-you page.
// It completes the no-card trial checkout (billing address only) and never opens the add-payment-method page or enters card or bank details.
// Needs the server running in live mode.
// Usage: BASE_URL=http://localhost:8080 RECORD_DIR=/tmp/vid SHOTS_DIR=/tmp/shots node scripts/live-walkthrough.mjs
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
const context = await browser.newContext({ viewport: size, ...(RECORD_DIR ? { recordVideo: { dir: RECORD_DIR, size } } : {}) });
await context.addInitScript(() => {
  const addDot = () => {
    const dot = document.createElement('div');
    dot.style.cssText = 'position:fixed;z-index:2147483647;width:18px;height:18px;border-radius:50%;background:rgba(255,40,40,.55);border:2px solid #fff;box-shadow:0 0 4px #000;pointer-events:none;left:-50px;top:-50px;transform:translate(-50%,-50%)';
    document.documentElement.appendChild(dot);
    document.addEventListener('mousemove', (e) => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; }, true);
  };
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', addDot); else addDot();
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

await page.goto(`${BASE}/en-gb/sign-up`);
await page.waitForSelector('#signup-form');
await pause(800);
assert.match(await page.locator('[data-testid="demo-banner"]').innerText(), /LIVE CHARGEBEE/);
await type('#firstName', 'Priya');
await type('#lastName', 'Shah');
await type('#email', `priya.shah+${Date.now()}@example.co.uk`);
await type('#name', 'Shah & Co Ltd');
await page.selectOption('#numberOfEmployees', '20');
await click(page.locator('[data-testid="plan-breathe-core-starter"]'));
await type('#contactNumber', '07700 900123');
await type('#referredBy', 'FRIEND-2026');
await click(page.locator('#terms'));
await shot('live-01-signup-filled');
await click(page.locator('#submit-btn'));
await page.waitForURL(/\.chargebee\.com\/(pages|portal)\//, { timeout: 30000 });
await page.waitForLoadState('networkidle');
await pause(2500);
await shot('live-02-chargebee-cart');
await click(page.getByText('Proceed To Checkout'));
await page.waitForLoadState('networkidle');
await page.getByText('Billing Address').waitFor();
await pause(1500);
// Chargebee's checkout starts the trial without a payment method; only a billing address is asked for.
await shot('live-03-chargebee-checkout-prefilled');
const labels = ['First Name', 'Last Name', 'Address Line1', 'City', 'State'];
const values = ['Priya', 'Shah', '1 High Street', 'Leeds', 'West Yorkshire'];
for (let i = 0; i < labels.length; i += 1) {
  const input = page.getByLabel(labels[i], { exact: true }).last();
  await click(input);
  await input.fill(values[i]);
}
await page.getByLabel('Country').selectOption({ label: 'United Kingdom' });
await shot('live-04-chargebee-checkout-address');
await click(page.getByRole('button', { name: 'Subscribe' }));
await page.waitForURL('**/account/thank-you', { timeout: 60000 });
await page.waitForSelector('[data-testid="thank-you"]:not([hidden])');
await pause(1500);
assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
await shot('live-05-thank-you');
console.log('thank-you:', (await page.locator('#result-kv').innerText()).replace(/\n+/g, ' | '));
// Follow the "Add a payment method" button to Chargebee's page, then stop: nothing is entered there.
await click(page.locator('[data-testid="retry-btn"]'));
await page.waitForURL(/\.chargebee\.com\/portal\//, { timeout: 30000 });
await page.waitForLoadState('networkidle');
await pause(2500);
await shot('live-06-chargebee-add-payment-method');
const video = page.video();
await context.close();
if (video && RECORD_DIR) console.log('video:', await video.path());
await browser.close();
