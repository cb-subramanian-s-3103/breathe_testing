// Live walkthrough: landing page -> Chargebee hosted checkout (stays on Chargebee's confirmation page) -> payment demo page -> Chargebee's add-payment-method overlay.
// It completes the no-card trial checkout (billing address only) and only opens and closes the add-payment-method overlay: it never enters card or bank details.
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
assert.match(await page.locator('[data-testid="demo-banner"]').innerText(), /Chargebee test site/);
await click(page.locator('[data-testid="plan-breathe-core-starter"] input[type="radio"]'));
await click(page.locator('#terms'));
await shot('live-01-landing-selected');
await click(page.locator('#submit-btn'));
await page.waitForSelector('iframe[data-testid="checkout-frame"][src*=".chargebee.com/"]', { timeout: 30000 });
assert.match(page.url(), /\/en-gb\/sign-up$/, 'the plan page stays open');
assert.ok(await page.locator('#plan-grid').isVisible(), 'the plan grid stays visible');
const checkout = page.frameLocator('[data-testid="checkout-frame"]');
await checkout.getByText('Proceed To Checkout').waitFor({ timeout: 30000 });
await pause(2500);
await shot('live-02-chargebee-cart');
await click(checkout.getByText('Proceed To Checkout'));
await checkout.getByText('Billing Address').waitFor({ timeout: 30000 });
await pause(1500);
// Chargebee's checkout starts the trial without a payment method; only a billing address is asked for.
await shot('live-03-chargebee-checkout');
const labels = ['First Name', 'Last Name', 'Email (optional)', 'Address Line1', 'City', 'State'];
const values = ['Priya', 'Shah', `priya.shah+${Date.now()}@example.co.uk`, '1 High Street', 'Leeds', 'West Yorkshire'];
for (let i = 0; i < labels.length; i += 1) {
  const input = checkout.getByLabel(labels[i], { exact: true }).last();
  await click(input);
  await input.fill(values[i]);
}
await checkout.getByLabel('Country').selectOption({ label: 'United Kingdom' });
await shot('live-04-chargebee-checkout-address');
await click(checkout.getByRole('button', { name: 'Subscribe' }));
await checkout.getByText('Thank you for your order').waitFor({ timeout: 60000 });
assert.match(page.url(), /\/en-gb\/sign-up$/, 'the confirmation stays inside the checkout iframe');
await shot('live-05-chargebee-confirmation');
console.log('after checkout, plan page still open:', new URL(page.url()).pathname);
await page.goto(`${BASE}/en-gb/sign-up`);
await page.waitForSelector('.plan-col');
await click(page.locator('[data-testid="nav-payment-demo"]'));
await page.waitForSelector('[data-testid="payment-ready"]:not([hidden])');
assert.equal((await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase(), 'in trial');
await pause(800);
await shot('live-06-payment-demo');
console.log('payment demo:', (await page.locator('#customer-kv').innerText()).replace(/\n+/g, ' | '));
// The button opens Chargebee's add-payment-method page as an overlay (Chargebee.js) on this same page. Nothing is
// entered there: the check is that it opens without CSP violations and that closing it refreshes the page in place.
await page.evaluate(() => {
  window.__noNavigation = true;
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
});
const callsBefore = await page.locator('#trace summary').innerText();
await click(page.locator('[data-testid="add-payment-btn"]'));
await page.waitForSelector('iframe[src*=".chargebee.com/"]', { timeout: 30000 });
await page.waitForLoadState('networkidle');
await pause(4000);
assert.match(page.url(), /\/payment-demo$/, 'the overlay opens on the payment demo page');
assert.ok(await page.locator('[data-testid="cust-email"]').isVisible(), 'the page stays visible behind the overlay');
assert.deepEqual(await page.evaluate(() => window.__csp), [], 'no CSP violations on the payment demo page');
await shot('live-07-payment-demo-overlay');
await page.keyboard.press('Escape');
await page.waitForFunction((before) => document.querySelector('#trace summary').innerText !== before, callsBefore, { timeout: 15000 });
assert.equal(await page.evaluate(() => window.__noNavigation === true), true, 'closing the overlay refreshes in place');
console.log('overlay opened and closed without navigation or CSP violations');
const video = page.video();
await context.close();
if (video && RECORD_DIR) console.log('video:', await video.path());
await browser.close();
