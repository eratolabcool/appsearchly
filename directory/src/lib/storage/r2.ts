export type AllowedImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

export const ALLOWED_IMAGE_MIMES: readonly AllowedImageMime[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
];

export const MIME_TO_EXT: Record<AllowedImageMime, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<string, AllowedImageMime> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

const MEDIA_KEY_RE =
  /^submissions\/\d{4}-(0[1-9]|1[0-2])\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$/i;

export interface R2ObjectLike {
  body: ReadableStream<Uint8Array>;
  size?: number;
  etag?: string;
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
  };
}

export interface R2BucketLike {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream<Uint8Array>,
    options?: {
      httpMetadata?: {
        contentType?: string;
        cacheControl?: string;
      };
    }
  ): Promise<unknown>;
  get(key: string): Promise<R2ObjectLike | null>;
}

export function isAllowedImageMime(value: string | null | undefined): value is AllowedImageMime {
  if (!value) return false;
  return (ALLOWED_IMAGE_MIMES as readonly string[]).includes(value.toLowerCase());
}

export function detectImageMimeFromMagicBytes(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // WEBP: "RIFF" (0..3) + "WEBP" (8..11)
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export type ImageValidationResult =
  | { ok: true; mime: AllowedImageMime; ext: string }
  | { ok: false; status: 400 | 413 | 415; error: string };

export function validateUploadedImage(
  declaredMimeRaw: string | null | undefined,
  bytes: Uint8Array
): ImageValidationResult {
  const declaredMime = declaredMimeRaw?.split(';')[0]?.trim().toLowerCase() || '';

  if (bytes.byteLength === 0) {
    return { ok: false, status: 400, error: 'Uploaded file is empty.' };
  }

  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: 'File exceeds maximum size of 2 MB.' };
  }

  if (!isAllowedImageMime(declaredMime)) {
    return {
      ok: false,
      status: 415,
      error: 'Unsupported image format. Only PNG, JPEG, and WebP files are allowed (SVG is not permitted).',
    };
  }

  const detected = detectImageMimeFromMagicBytes(bytes);
  if (!detected) {
    return {
      ok: false,
      status: 415,
      error: 'File content does not match a valid PNG, JPEG, or WebP image.',
    };
  }

  if (detected !== declaredMime) {
    return {
      ok: false,
      status: 415,
      error: `Image content type mismatch: declared ${declaredMime} but detected ${detected}.`,
    };
  }

  return {
    ok: true,
    mime: detected,
    ext: MIME_TO_EXT[detected],
  };
}

export function generateMediaKey(ext: string, now: Date = new Date()): string {
  const safeExt = ext.toLowerCase() === 'jpeg' ? 'jpg' : ext.toLowerCase();
  if (!EXT_TO_MIME[safeExt]) {
    throw new Error(`Unsupported media extension: ${ext}`);
  }
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `submissions/${yyyy}-${mm}/${crypto.randomUUID().toLowerCase()}.${safeExt}`;
}

export function isValidMediaKey(rawKey: string | null | undefined): rawKey is string {
  if (typeof rawKey !== 'string') return false;
  if (!rawKey || rawKey.includes('\0') || rawKey.includes('\\') || rawKey.includes('..')) {
    return false;
  }
  if (rawKey.startsWith('/') || rawKey.endsWith('/')) {
    return false;
  }
  return MEDIA_KEY_RE.test(rawKey);
}

export function mimeFromMediaKey(key: string): AllowedImageMime | null {
  const dot = key.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = key.slice(dot + 1).toLowerCase();
  return EXT_TO_MIME[ext] ?? null;
}

export function resolveServedContentType(
  key: string,
  metadataContentType?: string | null
): AllowedImageMime | null {
  const candidate = metadataContentType?.split(';')[0]?.trim().toLowerCase();
  if (isAllowedImageMime(candidate)) {
    return candidate;
  }
  return mimeFromMediaKey(key);
}

export function buildMediaPublicUrl(key: string, r2PublicUrl?: string | null): string {
  const trimmed = r2PublicUrl?.trim();
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const base = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
        return `${base}/${key}`;
      }
    } catch {
      // Fall back to internal /api/media route
    }
  }
  return `/api/media/${key}`;
}

export function validateMediaSegments(segments: string[]): string | null {
  if (!Array.isArray(segments) || segments.length === 0) return null;
  const decodedSegments: string[] = [];

  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') return null;
    if (segment.includes('\\') || segment.includes('\0')) return null;

    let decoded = segment;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return null;
    }

    if (
      !decoded ||
      decoded === '.' ||
      decoded === '..' ||
      decoded.includes('/') ||
      decoded.includes('\\') ||
      decoded.includes('\0') ||
      decoded.includes('..')
    ) {
      return null;
    }
    decodedSegments.push(decoded);
  }

  const key = decodedSegments.join('/');
  return isValidMediaKey(key) ? key : null;
}

export function createR2MediaStorage(bucket: R2BucketLike, publicUrl?: string | null) {
  return {
    async putImage(
      declaredMime: string | null | undefined,
      bytes: Uint8Array,
      now: Date = new Date()
    ): Promise<
      | { ok: true; key: string; url: string; contentType: AllowedImageMime; size: number }
      | { ok: false; status: 400 | 413 | 415; error: string }
    > {
      const checked = validateUploadedImage(declaredMime, bytes);
      if (!checked.ok) return checked;

      const key = generateMediaKey(checked.ext, now);
      await bucket.put(key, bytes, {
        httpMetadata: {
          contentType: checked.mime,
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });

      return {
        ok: true,
        key,
        url: buildMediaPublicUrl(key, publicUrl),
        contentType: checked.mime,
        size: bytes.byteLength,
      };
    },

    async getImage(
      key: string
    ): Promise<
      | { ok: true; body: ReadableStream<Uint8Array>; contentType: AllowedImageMime; size?: number; etag?: string }
      | { ok: false; status: 400 | 404 }
    > {
      if (!isValidMediaKey(key)) {
        return { ok: false, status: 400 };
      }

      const object = await bucket.get(key);
      if (!object) {
        return { ok: false, status: 404 };
      }

      const contentType = resolveServedContentType(key, object.httpMetadata?.contentType);
      if (!contentType) {
        return { ok: false, status: 400 };
      }

      return {
        ok: true,
        body: object.body,
        contentType,
        size: object.size,
        etag: object.etag,
      };
    },
  };
}
