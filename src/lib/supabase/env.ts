import type { EnvConfig } from '@/types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

/**
 * Validates that a configured URL uses https:// (or http://localhost for local dev).
 */
function isValidSupabaseUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const isLocal =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    return parsed.protocol === 'https:' || isLocal;
  } catch {
    return false;
  }
}

export const envConfig: EnvConfig = {
  supabaseUrl,
  supabaseAnonKey,
  isSupabaseConfigured: isValidSupabaseUrl(supabaseUrl) && supabaseAnonKey.length > 0,
};
