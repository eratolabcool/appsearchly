import { getCloudflareBindings } from '../cloudflare';
import { getSupabaseEnv, resolveStorageMode } from '../config';
import { createD1Repository } from './d1';
import type { DirectoryRepository } from './interface';
import { createLocalSeedRepository } from './local-seed';
import { createSupabaseRepository } from './supabase';

let cachedRepo: DirectoryRepository | null = null;

export async function getDirectoryRepository(): Promise<DirectoryRepository> {
  const bindings = await getCloudflareBindings();
  const mode = resolveStorageMode(process.env, { hasD1Binding: Boolean(bindings.DB) });

  if (mode === 'd1') {
    if (!bindings.DB) {
      throw new Error('Cloudflare D1 binding "DB" is missing.');
    }
    return createD1Repository(bindings.DB);
  }

  if (cachedRepo && cachedRepo.mode === mode) {
    return cachedRepo;
  }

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
