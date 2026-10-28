import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { render } from '../dist-server/entry-server.js';
import { applyRelaunch } from '../src/content/relaunch.ts';
import { alignOriginalLayoutCopy } from '../src/content/original-layout-copy.ts';
import fs from 'node:fs/promises';
import { publicPaths } from '../src/content/seo.ts';
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5182';
const { document: current } = await (await fetch(base + '/api/website?action=public')).json();
const row = JSON.parse(await fs.readFile('backups/website/before-relaunch-1792525708661.json', 'utf8'));
const baseline = typeof row.published === 'string' ? JSON.parse(row.published) : row.published;
const content = alignOriginalLayoutCopy(applyRelaunch(current), baseline).document;
for (const path of publicPaths) for (const lang of ['de', 'en']) {
  const result = render(path, lang, content);
  const { document } = parseHTML(result.body);
  assert.equal(document.querySelectorAll('h1').length, 1, path);
  assert.ok(result.head.includes('canonical'));
  assert.ok(document.querySelector('main').textContent.length > 100, path);
  assert.equal(document.querySelectorAll('.public-hero,.public-section').length, 0, 'No redesigned sections');
}
console.log('SSR verified: eight original-layout pages in German and English, with rendered content and unique H1.');
