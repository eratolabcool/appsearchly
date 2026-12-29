import { getSupabaseEnv, resolveStorageMode } from '../config';
import type { DirectoryRepository } from './interface';
import { createLocalSeedRepository } from './local-seed';
import { createSupabaseRepository } from './supabase';

let cachedRepo: DirectoryRepository | null = null;

export function getDirectoryRepository(): DirectoryRepository {
  if (cachedRepo) return cachedRepo;

  const mode = resolveStorageMode();
  if (mode === 'supabase') {
    const env = getSupabaseEnv();
    if (!env) {
      throw new Error('Supabase configuration missing.');
    }
    cachedRepo = createSupabaseRepository(env.url, env.key);
    return cachedRepo;
  }

  cachedRepo = createLocalSeedRepository();
  return cachedRepo;
}

export function resetDirectoryRepositoryForTests(): void {
  cachedRepo = null;
}

export type { DirectoryRepository } from './interface';
