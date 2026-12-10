import urls from './media-map.json' with { type: 'json' };
import library from './media-library.json' with { type: 'json' };

// Media live in the "mario-media" Blob store (Julius' Vercel Pro team).
// media-map.json pairs each ImageKit original with its copy in the former, now blocked Blob store;
// media-library.json pairs each ImageKit original with its compressed copy in the media library.
// Stored URLs of either kind resolve to the library; anything not migrated stays where it is.
export const MEDIA_LIBRARY_ORIGIN = 'https://ge7krnbq8xw7farj.public.blob.vercel-storage.com/';
export const MEDIA_UPLOAD_URL = 'https://mario-media.vercel.app/api/upload';
export const VARIANT_WIDTHS = [400, 800, 1600, 2560] as const;

const canonical = (url: string) => {
  try { const parsed = new URL(url); return parsed.origin + decodeURIComponent(parsed.pathname).normalize('NFC'); } catch { return url; }
};
const originalByCopy = new Map(Object.entries(urls as Record<string, string>).map(([original, copy]) => [canonical(copy), original]));
const libraryByOriginal = new Map(Object.entries(library as Record<string, string>).map(([original, copy]) => [canonical(original), copy]));

export const resolveSiteAsset = (url: string) => {
  const original = originalByCopy.get(canonical(url)) || url;
  return libraryByOriginal.get(canonical(original)) || original;
};
export function mapAssets<T>(value: T): T {
  if (typeof value === 'string') return resolveSiteAsset(value) as T;
  if (Array.isArray(value)) return value.map(mapAssets) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapAssets(item)])) as T;
  return value;
}

// Library images exist as w400/w800/w1600/w2560 files next to each other; the stored URL is the largest.
const libraryVariant = (url: string) => {
  if (!url.startsWith(MEDIA_LIBRARY_ORIGIN)) return null;
  const match = url.match(/^(.*\/)w2560\.(webp|jpg)$/);
  return match ? (width: number) => `${match[1]}w${width}.${match[2]}` : null;
};
// Assets still on ImageKit (e.g. later ImageKit syncs) are resized there; c-at_max never upscales.
const IMAGEKIT_WIDTHS = [480, 800, 1200, 1600, 2000, 2560];
const resizableOnImageKit = (url: string) => url.startsWith('https://ik.imagekit.io/') && !/[?&]tr=/.test(url) && /\.(?:jpe?g|png|webp|avif)$/i.test(url.split(/[?#]/)[0]);
const imageKitUrl = (url: string, width: number) => `${url}${url.includes('?') ? '&' : '?'}tr=w-${width},c-at_max,q-80`;

/** The smallest stored version that is at least `width` pixels wide. */
export function imageUrl<T extends string | undefined>(url: T, width: number): T {
  if (!url) return url;
  const variant = libraryVariant(url);
  if (variant) return variant(VARIANT_WIDTHS.find(candidate => candidate >= width) ?? 2560) as T;
  return (resizableOnImageKit(url) ? imageKitUrl(url, width) : url) as T;
}
export function imageSrcSet(url: string | undefined) {
  if (!url) return undefined;
  const variant = libraryVariant(url);
  if (variant) return VARIANT_WIDTHS.map(width => `${variant(width)} ${width}w`).join(', ');
  return resizableOnImageKit(url) ? IMAGEKIT_WIDTHS.map(width => `${imageKitUrl(url, width)} ${width}w`).join(', ') : undefined;
}
