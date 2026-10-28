import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { parse } from '@babel/parser';
import { chromium } from '@playwright/test';
import { alignOriginalLayoutCopy } from '../src/content/original-layout-copy.ts';
process.loadEnvFile('.env.local');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5183';
const row = JSON.parse(await fs.readFile('backups/website/before-relaunch-1792525708661.json', 'utf8'));
const baseline = typeof row.published === 'string' ? JSON.parse(row.published) : row.published;
const clean = value => Array.isArray(value) ? value.map(clean) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !['start', 'end', 'loc', 'extra', 'comments', 'leadingComments', 'trailingComments', 'innerComments'].includes(key)).map(([key, item]) => [key, clean(item)])) : value;
const attributes = source => {
  const result = [];
  const visit = node => { if (!node || typeof node !== 'object') return; if (node.type === 'JSXAttribute' && ['className', 'style'].includes(node.name?.name) && node.value?.value !== 'sr-only') result.push(clean(node)); for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === 'object') visit(value); };
  visit(parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] }));
  return result;
};
for (const file of ['pages/HomePage', 'pages/WeddingsPage', 'pages/AnimalsPage', 'pages/PortraitPage', 'pages/AboutPage', 'pages/DestinationWeddingPage', 'ContactModal', 'Layout', 'RegionalSection', 'GoogleReviews']) {
  const path = `src/app/components/${file}.tsx`;
  const old = execFileSync('git', ['show', '3a99b311:' + path], { encoding: 'utf8' });
  assert.deepEqual(attributes(await fs.readFile(path, 'utf8')), attributes(old), path + ' preserves all visible classes and inline styles');
}
console.log('Original design verified: every visible class and inline style in ten restored components matches commit 3a99b311.');
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: 'reduce' });
if (process.env.LAYOUT_FIXTURE === '1') await context.route('**/api/website?action=public', async route => { const response = await route.fetch(); const data = await response.json(); await route.fulfill({ response, json: { ...data, document: alignOriginalLayoutCopy(data.document, baseline).document } }); });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await fs.mkdir('test-results/original-layout', { recursive: true });
try {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/hochzeiten', '/tierfotografie', '/portrait', '/ueber-mich', '/destination-wedding']) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      if (await page.getByRole('button', { name: 'Alle ablehnen', exact: true }).isVisible()) await page.getByRole('button', { name: 'Alle ablehnen', exact: true }).click();
      await page.locator('h1').waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => { let node = document.querySelector('h1'); while (node) { if (Number(getComputedStyle(node).opacity) < .99) return false; node = node.parentElement; } return true; });
      assert.equal(await page.locator('.public-hero,.public-section').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false, path + ' no overflow');
      assert.equal(await page.locator('h1').count(), 1);
      const text = await page.locator('main').innerText();
      assert.equal(/76\+|420\+|25% Anzahlung|72h bekommt|um Innsbruck berechne|Golden Hour|Bright & Airy|True to Life|Firmenfeiern/.test(text), false, path + ' corrected public copy');
      await page.screenshot({ path: `test-results/original-layout/${path.replaceAll('/', '') || 'home'}-${width}.png` });
      if (path === '/hochzeiten') {
        const names = (await page.locator('#packages p').allTextContents()).map(text => text.trim()).filter(text => ['ESSENTIAL', 'SIGNATURE', 'SIGNATURE PLUS+', 'CLASSIC', 'COMPLETE'].includes(text));
        assert.equal(names.length, 5);
        assert.ok(names.includes('SIGNATURE PLUS+'));
      }
    }
  }
  let fail = true;
  let mails = 0;
  await context.route('**/api/submit-inquiry', route => route.fulfill({ status: fail ? 500 : 200, json: fail ? { error: 'Test' } : { success: true } }));
  await context.route('**/api/send-email', route => { mails++; return route.fulfill({ status: 500, json: { error: 'Test' } }); });
  await page.goto(base + '/hochzeiten');
  await page.getByRole('button', { name: 'Hochzeit anfragen', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Kontaktanfrage' });
  await dialog.locator('#contact-name').fill('Test Paar');
  await dialog.locator('#contact-email').fill('test@example.invalid');
  await dialog.locator('#contact-message').fill('Dies ist ein abgefangener Test.');
  await dialog.locator('input[type=checkbox][required]').check();
  await dialog.locator('button[type=submit]').click();
  await dialog.getByText('Etwas ist schiefgelaufen. Bitte versucht es erneut.').waitFor();
  assert.equal(mails, 0);
  assert.equal(await dialog.locator('#contact-name').inputValue(), 'Test Paar');
  fail = false;
  await dialog.locator('button[type=submit]').click();
  await dialog.locator('#contact-name').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('Original-layout pages and corrected text verified on desktop/mobile. Original form preserves inputs on failure and requires CRM success. No real lead or mail sent.');
} finally { await browser.close(); }
