interface BucketEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function createRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
}) {
  const store = new Map<string, BucketEntry>();

  function prune(now: number) {
    if (store.size < 500) return;
    const cutoff = now - options.windowMs;
    for (const [key, entry] of store.entries()) {
      const kept = entry.timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        store.delete(key);
      } else {
        entry.timestamps = kept;
      }
    }
  }

  return {
    check(key: string, now: number = Date.now()): RateLimitResult {
      prune(now);
      const cutoff = now - options.windowMs;
      const entry = store.get(key) ?? { timestamps: [] };
      const recent = entry.timestamps.filter((ts) => ts > cutoff);

      if (recent.length >= options.maxRequests) {
        const oldest = recent[0] ?? now;
        const retryAfterMs = Math.max(1000, oldest + options.windowMs - now);
        store.set(key, { timestamps: recent });
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      recent.push(now);
      store.set(key, { timestamps: recent });
      return {
        allowed: true,
        remaining: Math.max(0, options.maxRequests - recent.length),
        retryAfterSeconds: 0,
      };
    },
    reset() {
      store.clear();
    },
  };
}

export const submitRateLimiter = createRateLimiter({
  maxRequests: 10,
  windowMs: 10 * 60 * 1000,
});

export const uploadRateLimiter = createRateLimiter({
  maxRequests: 20,
  windowMs: 10 * 60 * 1000,
});

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}
