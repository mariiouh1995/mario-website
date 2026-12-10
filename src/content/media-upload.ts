import { upload } from '@vercel/blob/client';
import { MEDIA_UPLOAD_URL, VARIANT_WIDTHS } from './media';

// Admin uploads go straight from the browser to the media library (Vercel Blob).
// Photos are compressed here first: four widths as WebP (JPEG where the browser cannot
// encode WebP), without camera metadata. SVG/GIF and videos are uploaded unchanged.
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
const QUALITY = 0.8;
const VIDEO_EXTENSIONS: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

export type UploadedMedia = { url: string; type: 'image' | 'video' };

const folderFor = (name: string) => {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'media';
  return `uploads/${base}-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
};

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Bild konnte nicht komprimiert werden.'))), type, quality));

/** Encodes the largest width first and scales each smaller width from the previous one. */
export async function compressImage(file: File) {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new Error('Dieses Bildformat kann der Browser nicht lesen. Bitte als JPG, PNG oder WebP hochladen.'); }
  let source: CanvasImageSource = bitmap;
  let sourceWidth = bitmap.width;
  let sourceHeight = bitmap.height;
  let type = 'image/webp';
  const variants: Array<{ width: number; blob: Blob }> = [];
  try {
    for (const width of [...VARIANT_WIDTHS].reverse()) {
      const targetWidth = Math.min(width, sourceWidth);
      const targetHeight = Math.max(1, Math.round(sourceHeight * (targetWidth / sourceWidth)));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Bild konnte nicht komprimiert werden.');
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, targetWidth, targetHeight);
      let blob = await toBlob(canvas, type, QUALITY);
      if (blob.type !== type) { type = 'image/jpeg'; blob = await toBlob(canvas, type, 0.85); }
      variants.push({ width, blob });
      source = canvas; sourceWidth = targetWidth; sourceHeight = targetHeight;
    }
  } finally { bitmap.close(); }
  // Every file of one image must share the extension, so re-encode as JPEG if WebP failed midway.
  if (variants.some(variant => variant.blob.type !== type)) throw new Error('Bild konnte nicht einheitlich komprimiert werden. Bitte erneut versuchen.');
  return { variants, extension: type === 'image/webp' ? 'webp' : 'jpg' };
}

export async function uploadMedia(file: File, password: string, onProgress: (percent: number) => void): Promise<UploadedMedia> {
  const folder = folderFor(file.name);
  const send = async (pathname: string, body: Blob, contentType: string, uploadedBefore: number, total: number) => {
    try {
      const result = await upload(pathname, body, {
        access: 'public',
        handleUploadUrl: MEDIA_UPLOAD_URL,
        clientPayload: JSON.stringify({ password }),
        contentType,
        multipart: body.size > 8 * 1024 * 1024,
        onUploadProgress: event => onProgress(Math.min(100, Math.round(((uploadedBefore + event.loaded) / total) * 100))),
      });
      return result.url;
    } catch (error: any) {
      // The token service answers 401 for a wrong admin password and 400 for unexpected files.
      if (/client token/i.test(error?.message || '')) throw new Error('Upload nicht freigegeben. Bitte im Admin neu anmelden und erneut versuchen.');
      throw error;
    }
  };

  if (file.type.startsWith('video/')) {
    const extension = VIDEO_EXTENSIONS[file.type];
    if (!extension) throw new Error('Bitte Videos als MP4 oder WebM hochladen.');
    if (file.size > MAX_VIDEO_BYTES) throw new Error('Das Video ist größer als 60 MB. Bitte vorher komprimieren (z. B. 1280 px, ohne Ton).');
    return { url: await send(`${folder}/video.${extension}`, file, file.type, 0, file.size), type: 'video' };
  }
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return { url: await send(`${folder}/original.${file.type === 'image/gif' ? 'gif' : 'svg'}`, file, file.type, 0, file.size), type: 'image' };
  }
  if (!file.type.startsWith('image/')) throw new Error('Bitte nur Bilder oder Videos hochladen.');

  const { variants, extension } = await compressImage(file);
  const total = variants.reduce((sum, variant) => sum + variant.blob.size, 0);
  let uploaded = 0;
  let largest = '';
  for (const variant of variants) {
    const url = await send(`${folder}/w${variant.width}.${extension}`, variant.blob, variant.blob.type, uploaded, total);
    if (variant.width === 2560) largest = url;
    uploaded += variant.blob.size;
  }
  return { url: largest, type: 'image' };
}
