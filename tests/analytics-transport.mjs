import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5180';
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: 'reduce' });
const hits = [];
await context.route(/https:\/\/[^/]*google-analytics\.com\//, async route => {
  const request = route.request();
  const common = new URL(request.url()).searchParams;
  for (const body of (request.postData() || '').split('\n')) hits.push(Object.fromEntries(new URLSearchParams(common.toString() + '&' + body)));
  await route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
});
await context.route('**/api/submit-inquiry', route => route.fulfill({ json: { success: true } }));
await context.route('**/api/send-email', route => route.fulfill({ json: { success: true } }));
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
try {
  await page.goto(base + '/hochzeiten?utm_source=analytics_test&utm_medium=test&utm_campaign=verification&email=private%40example.invalid', { waitUntil: 'domcontentloaded', referer: 'https://www.google.com/search?q=private' });
  await page.getByRole('button', { name: 'Alle ablehnen', exact: true }).click();
  assert.equal(hits.length, 0);
  await page.getByRole('button', { name: 'Cookie-Einstellungen', exact: true }).click();
  const consent = page.getByRole('dialog', { name: 'Deine Privatsphäre' });
  await consent.locator('label').filter({ hasText: 'Google Analytics' }).locator('input').check();
  await consent.getByRole('button', { name: 'Auswahl speichern', exact: true }).click();
  await page.getByRole('button', { name: 'Hochzeit anfragen', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Kontaktanfrage' });
  await form.locator('#contact-name').fill('PRIVATE TEST NAME');
  await form.locator('#contact-email').fill('private@example.invalid');
  await form.locator('#contact-message').fill('PRIVATE TEST MESSAGE');
  await form.locator('input[type=checkbox][required]').check();
  await form.locator('button[type=submit]').click();
  await form.getByText('Vielen Dank! Ich melde mich bald bei euch.').waitFor();
  // Wait for the real gtag library to flush its batched collect request.
  for (let i = 0; i < 30 && !hits.some(x => x.en === 'generate_lead'); i++) await new Promise(resolve => setTimeout(resolve, 500));
  assert.equal(hits.filter(x => x.en === 'page_view').length, 1, 'Real gtag produces one page_view collect hit');
  assert.equal(hits.filter(x => x.en === 'inquiry_start').length, 1);
  assert.deepEqual(errors, []);
  assert.equal(hits.filter(x => x.en === 'generate_lead').length, 1);
  assert.equal(hits.find(x => x.en === 'generate_lead')['ep.lead_type'], 'wedding');
  const raw = JSON.stringify(hits);
  for (const forbidden of ['private@example', 'PRIVATE TEST', '/search?q=']) assert.equal(raw.includes(forbidden), false);
  assert.ok(hits.every(x => !x.tid || x.tid === 'G-YPBWYFCNYX'));
  console.log('PASS: real Google gtag produced page_view, inquiry_start and generate_lead collect packets for the correct measurement ID; collect requests intercepted before transmission. Events:', hits.map(x => x.en).filter(Boolean).join(', '));
} finally { await browser.close(); }
