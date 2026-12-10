import urls from './media-map.json' with { type: 'json' };

// media-map.json pairs each ImageKit original with the copy once imported to Vercel Blob.
// Blob is no longer used for delivery: stored Blob URLs resolve back to their ImageKit
// original, and the hero clips resolve to compressed copies served from public/videos.
const mapping: Record<string, string> = urls;
const canonical = (url: string) => {
  try { const parsed = new URL(url); return parsed.origin + decodeURIComponent(parsed.pathname).normalize('NFC'); } catch { return url; }
};
const originalByCopy = new Map(Object.entries(mapping).map(([original, copy]) => [canonical(copy), original]));
const IMAGEKIT_LIBRARY = 'https://ik.imagekit.io/r2yqrg6np/';
const heroVideos = new Map([
  ['Wedding Clip für Wesbeite_ProRes422_1080p.mp4', '/videos/wedding-hero-v1.mp4'],
  ['LöwenClip_für_Webseite_compressed.mp4', '/videos/loewen-hero-v1.mp4'],
  ['Madeira Clip für Webseite.mp4', '/videos/madeira-hero-v1.mp4'],
].map(([name, path]) => [canonical(IMAGEKIT_LIBRARY + name), path]));

export const resolveSiteAsset = (url: string) => {
  const original = originalByCopy.get(canonical(url)) || url;
  return heroVideos.get(canonical(original)) || original;
};
export function mapAssets<T>(value: T): T {
  if (typeof value === 'string') return resolveSiteAsset(value) as T;
  if (Array.isArray(value)) return value.map(mapAssets) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapAssets(item)])) as T;
  return value;
}

const RESPONSIVE_WIDTHS = [480, 800, 1200, 1600, 2000, 2560];
const resizable = (url: string) => url.startsWith('https://ik.imagekit.io/') && !/[?&]tr=/.test(url) && /\.(?:jpe?g|png|webp|avif)$/i.test(url.split(/[?#]/)[0]);

/** Resized ImageKit delivery (WebP/AVIF by browser support); c-at_max never upscales the original. */
export function imageUrl<T extends string | undefined>(url: T, width: number): T {
  if (!url || !resizable(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}tr=w-${width},c-at_max,q-80` as T;
}
export function imageSrcSet(url: string | undefined) {
  if (!url || !resizable(url)) return undefined;
  return RESPONSIVE_WIDTHS.map(width => `${imageUrl(url, width)} ${width}w`).join(', ');
}
