import fs from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import postgres from 'postgres';
import { alignOriginalLayoutCopy } from '../src/content/original-layout-copy.ts';
import { validateSiteDocument } from '../src/content/site-content.ts';
process.loadEnvFile('.env.local');
const parse = value => typeof value === 'string' ? JSON.parse(value) : value;
const backupPath = 'backups/website/before-relaunch-1792525708661.json';
const baselineRow = JSON.parse(await fs.readFile(backupPath, 'utf8'));
const db = postgres(process.env.MARIO_DATABASE_URL || process.env.DATABASE_URL, { ssl: 'require', prepare: false, max: 1 });
const apply = process.argv.includes('--apply');
try {
  await db.begin(async tx => {
    const [row] = await tx`SELECT * FROM mario_website_content WHERE id='website' FOR UPDATE`;
    const result = {};
    const skipped = [];
    let changed = false;
    for (const column of ['draft', 'published']) {
      const original = parse(row[column]);
      const aligned = alignOriginalLayoutCopy(original, parse(baselineRow[column]));
      result[column] = aligned.document;
      skipped.push(...aligned.skipped.map(field => column + ':' + field));
      validateSiteDocument(aligned.document);
      changed ||= !isDeepStrictEqual(original, aligned.document);
    }
    console.log(JSON.stringify({ apply, changed, skipped, customerDataTouched: false, photoPackages: result.published.stories.filter(story => story.content.component === 'package' && story.content.category === 'wedding-photo' && story.content.public_visible).map(story => story.content.name) }));
    if (!apply || !changed) return;
    await fs.mkdir('backups/website', { recursive: true });
    await fs.writeFile(`backups/website/before-original-layout-copy-${Date.now()}.json`, JSON.stringify(row));
    await tx`UPDATE mario_website_content SET draft=${JSON.stringify(result.draft)}::jsonb, published=${JSON.stringify(result.published)}::jsonb, revision=revision+1, published_at=now(), updated_at=now() WHERE id='website'`;
  });
} finally { await db.end(); }
