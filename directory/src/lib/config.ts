export type StorageMode = 'supabase' | 'local-seed';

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

export function getSupabaseEnv(env: NodeJS.ProcessEnv = process.env): {
  url: string;
  key: string;
} | null {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || env.SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

export function resolveStorageMode(env: NodeJS.ProcessEnv = process.env): StorageMode {
  const explicit = env.DIRECTORY_STORAGE_MODE?.trim().toLowerCase();
  const supabase = getSupabaseEnv(env);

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
      `Unsupported DIRECTORY_STORAGE_MODE "${explicit}". Use "supabase" or "local-seed".`
    );
  }

  if (supabase) {
    return 'supabase';
  }

  if (env.NODE_ENV === 'production') {
    throw new Error(
      'Fail-closed configuration error: in production, configure SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY), or explicitly set DIRECTORY_STORAGE_MODE=local-seed.'
    );
  }

  return 'local-seed';
}
