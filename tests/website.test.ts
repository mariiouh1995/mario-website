import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPublicText, publicStories, validateSiteDocument } from '../src/content/site-content';
import { parseConsent } from '../src/app/components/consent';
import { youtubeEmbedUrl } from '../src/content/youtube';
import { getImageFraming, positionCss, setImageFraming, validImageFraming } from '../src/content/image-framing';
import { applyRelaunch, withRelaunchDefaults } from '../src/content/relaunch';
import { validatePublicInquiry } from '../src/content/inquiry';
import { alignOriginalLayoutCopy } from '../src/content/original-layout-copy';
import { imageSrcSet, imageUrl, mapAssets, MEDIA_LIBRARY_ORIGIN, resolveSiteAsset } from '../src/content/media';
import mediaMap from '../src/content/media-map.json' with { type: 'json' };

test('old Blob copies and ImageKit originals resolve to the media library', () => {
  const entries = Object.entries(mediaMap as Record<string, string>);
  for (const [original, copy] of entries) {
    const resolved = resolveSiteAsset(copy);
    assert.ok(resolved.startsWith(MEDIA_LIBRARY_ORIGIN), `${copy} -> ${resolved}`);
    assert.equal(resolveSiteAsset(original), resolved, 'original and old copy resolve alike');
    assert.equal(resolveSiteAsset(resolved), resolved, 'resolving is idempotent');
    assert.match(resolved, original.includes('.mp4') ? /\/library\/videos\/[a-z]+-hero-v1\.mp4$/ : /\/(w2560\.webp|original\.(svg|gif))$/);
  }
  const videos = entries.filter(([original]) => original.includes('.mp4')).map(([, copy]) => resolveSiteAsset(copy).split('/').pop()).sort();
  assert.deepEqual(videos, ['loewen-hero-v1.mp4', 'madeira-hero-v1.mp4', 'wedding-hero-v1.mp4']);
  const [, imageCopy] = entries.find(([original]) => original.includes('.jpg'))!;
  assert.deepEqual(mapAssets({ hero: imageCopy, title: 'Hochzeit' }), { hero: resolveSiteAsset(imageCopy), title: 'Hochzeit' });
  assert.equal(resolveSiteAsset('https://example.com/a.jpg'), 'https://example.com/a.jpg');
});
test('library images pick the smallest sufficient width', () => {
  const largest = MEDIA_LIBRARY_ORIGIN + 'library/r52-0800-d46861d3/w2560.webp';
  assert.equal(imageUrl(largest, 160), MEDIA_LIBRARY_ORIGIN + 'library/r52-0800-d46861d3/w400.webp');
  assert.equal(imageUrl(largest, 800), MEDIA_LIBRARY_ORIGIN + 'library/r52-0800-d46861d3/w800.webp');
  assert.equal(imageUrl(largest, 1200), MEDIA_LIBRARY_ORIGIN + 'library/r52-0800-d46861d3/w1600.webp');
  assert.equal(imageUrl(largest, 4000), largest);
  assert.equal(imageSrcSet(largest), ['400', '800', '1600', '2560'].map(width => `${MEDIA_LIBRARY_ORIGIN}library/r52-0800-d46861d3/w${width}.webp ${width}w`).join(', '));
  const upload = MEDIA_LIBRARY_ORIGIN + 'uploads/hochzeit-1a2b3c4d5e/w2560.jpg';
  assert.equal(imageUrl(upload, 800), MEDIA_LIBRARY_ORIGIN + 'uploads/hochzeit-1a2b3c4d5e/w800.jpg');
  const logo = MEDIA_LIBRARY_ORIGIN + 'library/logo-ms-12345678/original.svg';
  assert.equal(imageUrl(logo, 800), logo);
  assert.equal(imageSrcSet(logo), undefined);
});
test('images still on ImageKit are resized there without upscaling', () => {
  assert.equal(imageUrl('https://ik.imagekit.io/r2yqrg6np/Other/a.jpg?updatedAt=1', 800), 'https://ik.imagekit.io/r2yqrg6np/Other/a.jpg?updatedAt=1&tr=w-800,c-at_max,q-80');
  assert.equal(imageUrl('https://ik.imagekit.io/r2yqrg6np/a.jpg', 160), 'https://ik.imagekit.io/r2yqrg6np/a.jpg?tr=w-160,c-at_max,q-80');
  assert.equal(imageUrl('https://ik.imagekit.io/r2yqrg6np/Logo%20MS.svg', 800), 'https://ik.imagekit.io/r2yqrg6np/Logo%20MS.svg');
  assert.equal(imageUrl(MEDIA_LIBRARY_ORIGIN + 'library/videos/wedding-hero-v1.mp4', 800), MEDIA_LIBRARY_ORIGIN + 'library/videos/wedding-hero-v1.mp4');
  assert.equal(imageUrl('https://ik.imagekit.io/r2yqrg6np/a.jpg?tr=w-100', 800), 'https://ik.imagekit.io/r2yqrg6np/a.jpg?tr=w-100');
  assert.equal(imageUrl(undefined, 800), undefined);
  assert.match(imageSrcSet('https://ik.imagekit.io/r2yqrg6np/a.jpg')!, /tr=w-480,c-at_max,q-80 480w, .* 2560w$/);
  assert.equal(imageSrcSet('https://example.com/a.jpg'), undefined);
});

test('published packages hide prices and excluded services without changing customer records', () => {
  const stories: any[] = [
    { full_slug: 'packages/photo', name: 'Signature', content: { component: 'package', name: 'Signature', price: '3290', features: '8 Stunden\ndas Spieglein\n700 Bilder' } },
    { full_slug: 'addons/mirror', content: { component: 'addon', text_de: 'das Spieglein' } },
    { full_slug: 'faqs/mirror', content: { component: 'faq_item', question_de: 'Was ist das Spieglein?' } },
  ];
  const result = publicStories(stories);
  assert.equal(result.length, 1);
  assert.equal(result[0].content.price, 'Auf Anfrage');
  assert.equal(result[0].content.features, '8 Stunden\n700 Bilder');
  assert.equal(stories[0].content.price, '3290');
  assert.equal(cleanPublicText('ab 2.090€ / 500 EUR'), 'Auf Anfrage / Auf Anfrage');
});
test('editing validation prevents executable URLs and event handlers', () => {
  const base = { stories: [], edits: [], media: [], capturedAt: '' };
  assert.doesNotThrow(() => validateSiteDocument(base));
  const edit = { id: 'test', page: '/', lang: 'de', selector: '#root a', kind: 'attribute', original: '/', value: 'javascript:alert(1)', attribute: 'href' };
  assert.throws(() => validateSiteDocument({ ...base, edits: [edit] }));
  assert.throws(() => validateSiteDocument({ ...base, edits: [{ ...edit, attribute: 'onclick', value: 'alert(1)' }] }));
  assert.doesNotThrow(() => validateSiteDocument({ ...base, edits: [{ ...edit, page: '*', value: 'https://example.com' }] }));
});
test('legacy packages with empty category are assigned by their preserved slug', () => {
  const [story] = publicStories([{ full_slug: 'packages/signature-wedding-photo', name: 'Signature', content: { component: 'package', category: '', name: 'Signature' } } as any]);
  assert.equal(story.content.category, 'wedding-photo');
});
test('consent requires explicit versioned choices and expires after 180 days', () => {
  const now = Date.parse('2026-10-20T12:00:00Z');
  const value = { version: 2, necessary: true, analytics: false, externalMedia: false, timestamp: new Date(now).toISOString() };
  assert.deepEqual(parseConsent(JSON.stringify(value), now), value);
  assert.equal(parseConsent(JSON.stringify({ ...value, version: 1 }), now), null);
  assert.equal(parseConsent(JSON.stringify({ ...value, timestamp: '2025-01-01' }), now), null);
  assert.equal(parseConsent(JSON.stringify({ ...value, analytics: 'true' }), now), null);
  assert.equal(parseConsent('{broken'), null);
});
test('video URLs accept YouTube links without permitting arbitrary iframe origins', () => {
  assert.equal(youtubeEmbedUrl('https://youtu.be/B5ncNtkQkKs'), 'https://www.youtube-nocookie.com/embed/B5ncNtkQkKs?rel=0');
  assert.equal(youtubeEmbedUrl('https://www.youtube.com/watch?v=B5ncNtkQkKs'), 'https://www.youtube-nocookie.com/embed/B5ncNtkQkKs?rel=0');
  assert.equal(youtubeEmbedUrl('https://example.com/embed/B5ncNtkQkKs'), '');
  assert.equal(youtubeEmbedUrl('javascript:alert(1)'), '');
});
import { addGalleryImages, changeGalleryImage, galleryRows, galleryUrl, moveGalleryImage } from '../src/content/gallery';

test('public price replacement never consumes punctuation or the word eure', () => {
  for (const text of ['Euer Moment. Eure Bilder', 'Euer Tag, eure Geschichte', 'Anfrage, eure Wünsche', 'Everything, euros included']) assert.equal(cleanPublicText(text), text);
  assert.equal(cleanPublicText('Paket 550,50 € und 1.200 EUR'), 'Paket Auf Anfrage und Auf Anfrage');
});

test('gallery operations preserve page boundaries, handle imported duplicates and persist order', () => {
  const make = (id: string, page: string, url: string, order: number): any => ({ uuid: id, slug: id, full_slug: 'gallery/' + id, name: id, content: { component: 'gallery_image', page, image_url: url, sort_order: order } });
  const initial = [make('a', 'hochzeit', 'https://example.com/a.jpg', 1), make('b', 'hochzeit', 'https://example.com/b.jpg', 2), make('copy-a', 'hochzeit', 'https://example.com/a.jpg', 3), make('animal', 'tiere', 'https://example.com/a.jpg', 1)];
  assert.deepEqual(galleryRows(initial, 'hochzeit').map(row => row.slug), ['a', 'b']);
  const moved = moveGalleryImage(initial, 'hochzeit', ['gallery/a', 'gallery/b'], 'gallery/b', -1);
  assert.deepEqual(galleryRows(moved, 'hochzeit').map(row => row.slug), ['b', 'a']);
  const updated = changeGalleryImage(moved, initial[0], { image_url: 'https://example.com/c.jpg', category: 'party' });
  assert.equal(updated.filter(row => row.content.page === 'hochzeit' && galleryUrl(row) === 'https://example.com/c.jpg').length, 2);
  const deleted = changeGalleryImage(updated, galleryRows(updated, 'hochzeit')[1], null);
  assert.equal(galleryRows(deleted, 'hochzeit').length, 1);
  assert.equal(galleryRows(deleted, 'tiere').length, 1);
  const added = addGalleryImages(deleted, 'hochzeit', 'standesamt', [{ url: 'https://example.com/b.jpg', name: 'duplicate', type: 'image' }, { url: 'https://example.com/new.jpg', name: 'New', type: 'image' }]);
  assert.equal(galleryRows(added, 'hochzeit').length, 2);
  assert.equal(galleryRows(added, 'hochzeit')[1].content.category, 'standesamt');
  assert.equal(initial[0].content.sort_order, 1, 'source is not mutated');
});

test('image framing keeps desktop and mobile positions independent and restores defaults', () => {
  const url = 'https://example.com/portrait.jpg';
  const original: any[] = [{ url, name: 'Portrait', type: 'image' }];
  const framing = { desktop: { x: 50, y: 0 }, mobile: { x: 100, y: 50 } };
  const next = setImageFraming(original, url, framing);
  assert.deepEqual(getImageFraming(url, next), framing);
  assert.equal(positionCss(getImageFraming(url, next).mobile), '100% 50%');
  assert.equal(original[0].framing, undefined);
  assert.deepEqual(getImageFraming(url, setImageFraming(next, url)), { desktop: { x: 50, y: 50 }, mobile: { x: 50, y: 50 } });
  assert.equal(validImageFraming(framing), true);
  assert.equal(validImageFraming({ ...framing, mobile: { x: 101, y: 50 } }), false);
  assert.equal(validImageFraming({ ...framing, desktop: { x: NaN, y: 0 } }), false);
  assert.throws(() => validateSiteDocument({ stories: [], edits: [], media: [{ url, name: 'Invalid', type: 'image', framing: { desktop: { x: 0, y: 0 }, mobile: { x: 'url(script)', y: 0 } } }] }));
});

test('relaunch changes only public content, preserves galleries and supports subsequent editor changes', () => {
  const original: any = { capturedAt: 'original', stories: [
    { full_slug: 'pages/home', content: { hero_tagline_de: 'Old copy', hero_image: 'https://example.com/original.jpg' } },
    { full_slug: 'gallery/a', content: { component: 'gallery_image', image_url: 'https://example.com/a.jpg' } },
    { full_slug: 'packages/classic-wedding-photo', content: { component: 'package', category: 'wedding-photo', name: 'CLASSIC' } },
  ], edits: [], media: [{ url: 'https://example.com/a.jpg', name: 'Original', type: 'image', framing: { desktop: { x: 0, y: 0 }, mobile: { x: 50, y: 50 } } }] };
  const next = applyRelaunch(original);
  assert.equal(original.stories[0].content.hero_tagline_de, 'Old copy');
  assert.deepEqual(next.media, original.media);
  assert.deepEqual(next.stories.find(story => story.full_slug === 'gallery/a'), original.stories[1]);
  assert.equal(next.stories.find(story => story.full_slug === 'pages/home')!.content.hero_image, 'https://example.com/original.jpg');
  const packages = next.stories.filter(story => story.content.component === 'package' && story.content.category === 'wedding-photo' && story.content.public_visible);
  assert.deepEqual(packages.map(story => story.content.name), ['Standesamt', 'Hochzeitsreportage', 'Ganzer Hochzeitstag']);
  for (const story of packages) { assert.equal(story.content.price, 'Auf Anfrage'); assert.equal(/48h|72h|Innsbruck|\.\.\./.test(story.content.features + story.content.features_en), false); }
  next.stories.find(story => story.full_slug === 'pages/home')!.content.hero_tagline_de = 'Mario hat das bearbeitet';
  assert.deepEqual(applyRelaunch(next), next, 'Migration is idempotent and never resets later edits');
  assert.equal(withRelaunchDefaults(next).stories.find(story => story.full_slug === 'pages/home')!.content.hero_tagline_de, 'Mario hat das bearbeitet');
});

test('public enquiry validation accepts optional phone and open dates, and rejects invalid payloads', () => {
  const input = { name: 'Lisa & Armin', email: 'lisa@example.com', date: 'noch offen', locationAddress: 'Söll', message: 'Foto und Film, bitte.', interests: ['Hochzeit Foto + Film'] };
  assert.equal(validatePublicInquiry(input).phone, '');
  assert.equal(validatePublicInquiry(input).locationAddress, 'Söll');
  assert.throws(() => validatePublicInquiry({ ...input, email: 'not an email' }));
  assert.throws(() => validatePublicInquiry({ ...input, name: '<img>' }));
  assert.throws(() => validatePublicInquiry({ ...input, message: 'x'.repeat(6001) }));
  assert.throws(() => validatePublicInquiry({ ...input, selectedPackages: [{ name: {}, price: '' }] }));
  assert.throws(() => validatePublicInquiry(null));
});

test('original-layout copy preserves manual changes, media and SEO while restoring original package names', () => {
  const baseline: any = { capturedAt: '', edits: [], media: [], stories: [{ full_slug: 'pages/home', content: {} }, { full_slug: 'packages/essential-wedding-photo', content: { component: 'package', category: 'wedding-photo', name: 'ESSENTIAL', sort_order: 1, features: '6 Stunden fotografische Begleitung', subtitle: 'Original', subtitle_en: 'Original' } }] };
  const current = applyRelaunch(baseline);
  current.stories.find(story => story.full_slug === 'pages/home')!.content.seo_title_de = 'SEO bleibt';
  const own = current.stories.find(story => story.full_slug === 'pages/weddings')!;
  own.content.styles_intro_de = 'Marios eigene spätere Formulierung';
  const { document: aligned, skipped } = alignOriginalLayoutCopy(current, baseline);
  assert.equal(aligned.stories.find(story => story.full_slug === 'packages/essential-wedding-photo')!.content.name, 'ESSENTIAL');
  assert.equal(aligned.stories.find(story => story.full_slug === 'pages/home')!.content.seo_title_de, 'SEO bleibt');
  assert.equal(aligned.stories.find(story => story.full_slug === 'pages/weddings')!.content.styles_intro_de, 'Marios eigene spätere Formulierung');
  assert.ok(skipped.includes('pages/weddings.styles_intro_de'));
  assert.deepEqual(aligned.media, current.media);
  assert.deepEqual(alignOriginalLayoutCopy(aligned, baseline).document, aligned);
});
