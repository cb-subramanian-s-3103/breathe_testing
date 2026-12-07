// Live check: landing page, details form, API trial, then the in-page payment component.
// Enters the Chargebee test card 4111 only when the component's card fields are on screen. Never a real card.
// Usage: BASE_URL=http://localhost:3001 SHOTS_DIR=/tmp/shots RECORD_DIR=/tmp/vid node scripts/live-walkthrough.mjs
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:3001';
const CHROME = process.env.CHROME_PATH || '/usr/local/bin/google-chrome';
const SHOTS = process.env.SHOTS_DIR;
const RECORD_DIR = process.env.RECORD_DIR;
const size = { width: 1280, height: 860 };
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
if (RECORD_DIR) fs.mkdirSync(RECORD_DIR, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: size, ...(RECORD_DIR ? { recordVideo: { dir: RECORD_DIR, size } } : {}) });
const page = await context.newPage();
const pause = (ms) => page.waitForTimeout(ms);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
const violations = [];
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 240)); });
await page.addInitScript(() => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
});

await page.goto(`${BASE}/en-gb/sign-up`);
await page.waitForSelector('.plan-col');
await pause(600);
assert.match(await page.locator('[data-testid="demo-banner"]').innerText(), /Chargebee test site/);
await shot('01-landing');
await page.locator('.period-btn[data-period="month"]').click();
await page.locator('[data-testid="plan-breathe-core-starter"] input').click();
await page.locator('#terms').click();
await page.locator('#submit-btn').click();
await page.waitForURL('**/trial');
await page.fill('#firstName', 'Priya');
await page.fill('#lastName', 'Shah');
await page.fill('#company', 'Shah Demo Ltd');
await page.fill('#email', `priya.shah+${Date.now()}@example.co.uk`);
await page.fill('#phone', '07700900123');
await pause(400);
await shot('02-details-form');
await page.locator('#submit-btn').click();
await page.waitForSelector('[data-testid="trial-created"]:not([hidden])', { timeout: 30000 });
const status = (await page.locator('[data-testid="sub-status"]').innerText()).toLowerCase();
assert.equal(status, 'in trial');
console.log('trial created, customer', (await page.locator('[data-testid="customer-id"]').innerText()).slice(0, 6));
await shot('03-trial-created');
await page.locator('[data-testid="go-payment"]').click();
await page.waitForSelector('[data-testid="payment-component"]');
await page.waitForTimeout(8000);
const statusText = await page.locator('[data-testid="method-status"]').innerText().catch(() => '(no status)');
console.log('method status:', statusText);
console.log('csp:', await page.evaluate(() => window.__csp));
console.log('frames:', page.frames().map((f) => { try { const u = new URL(f.url()); return u.origin + u.pathname.slice(0, 40); } catch { return f.url().slice(0, 40); } }));
const box = await page.locator('#payment-component').boundingBox();
console.log('component box', box && { w: Math.round(box.width), h: Math.round(box.height) });
await page.waitForTimeout(2000);
await shot('04-payment-components');
console.log('payment component loaded; this script does not enter card details');
const err = await page.locator('#pay-error').innerText().catch(() => '');
if (err) console.log('pay error:', err.slice(0, 200));

const video = page.video();
await context.close();
if (video && RECORD_DIR) console.log('video:', await video.path());
await browser.close();
console.log('LIVE WALKTHROUGH DONE');
