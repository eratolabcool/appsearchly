export type StorageMode = 'd1' | 'supabase' | 'local-seed';

export const DEFAULT_SITE_URL = 'https://appsearchly.com';

export function getSiteUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.NEXT_PUBLIC_WEB_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fall back to canonical default
  }
  return DEFAULT_SITE_URL;
}

export function getR2PublicUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    }
  } catch {
    // Ignore invalid URL and fall back to /api/media route
  }
  return null;
}

export function getSupabaseEnv(env: NodeJS.ProcessEnv = process.env): {
  url: string;
  key: string;
} | null {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || env.SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

export function resolveStorageMode(
  env: NodeJS.ProcessEnv = process.env,
  options: { hasD1Binding?: boolean } = {}
): StorageMode {
  const explicit = env.DIRECTORY_STORAGE_MODE?.trim().toLowerCase();
  const hasD1Binding = Boolean(options.hasD1Binding);
  const supabase = getSupabaseEnv(env);

  if (explicit === 'd1') {
    if (!hasD1Binding) {
      throw new Error(
        'DIRECTORY_STORAGE_MODE is set to "d1", but Cloudflare D1 binding "DB" is missing.'
      );
    }
    return 'd1';
  }

  if (explicit === 'supabase') {
    if (!supabase) {
      throw new Error(
        'DIRECTORY_STORAGE_MODE is set to "supabase", but SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY/SUPABASE_ANON_KEY are missing.'
      );
    }
    return 'supabase';
  }

  if (explicit === 'local-seed') {
    return 'local-seed';
  }

  if (explicit && explicit !== '') {
    throw new Error(
      `Unsupported DIRECTORY_STORAGE_MODE "${explicit}". Use "d1", "supabase", or "local-seed".`
    );
  }

  if (hasD1Binding) {
    return 'd1';
  }

  if (supabase) {
    return 'supabase';
  }

  if (env.NODE_ENV === 'production') {
    throw new Error(
      'Fail-closed configuration error: in production, configure Cloudflare D1 binding "DB", SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY), or explicitly set DIRECTORY_STORAGE_MODE=local-seed.'
    );
  }

  return 'local-seed';
}
