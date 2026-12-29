import type { D1DatabaseLike } from './storage/d1';
import type { R2BucketLike } from './storage/r2';

export interface CloudflareBindings {
  DB?: D1DatabaseLike;
  MEDIA_BUCKET?: R2BucketLike;
  NEXT_PUBLIC_R2_PUBLIC_URL?: string;
}

export async function getCloudflareBindings(): Promise<CloudflareBindings> {
  try {
    const mod = await import('@opennextjs/cloudflare');
    const ctx = await mod.getCloudflareContext({ async: true });
    const env = (ctx?.env ?? {}) as Partial<CloudflareBindings>;
    return {
      DB: env.DB,
      MEDIA_BUCKET: env.MEDIA_BUCKET,
      NEXT_PUBLIC_R2_PUBLIC_URL: env.NEXT_PUBLIC_R2_PUBLIC_URL,
    };
  } catch {
    // Running outside OpenNext / Cloudflare Workers (e.g. local Node dev or unit tests)
    return {};
  }
}
