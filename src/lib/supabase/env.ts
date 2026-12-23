import type { EnvConfig } from '@/types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  ''
).trim();

/**
 * Validates that a configured URL uses https:// (or http://localhost for local dev).
 * Rejects empty strings or accidental server-only secret tokens if recognizable.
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

function isSafeBrowserKey(key: string): boolean {
  if (!key) return false;
  // Guard against accidentally pasting a Supabase secret key (`sb_secret_...`) into Vite env.
  if (key.startsWith('sb_secret_')) return false;
  return true;
}

export const envConfig: EnvConfig = {
  supabaseUrl,
  supabaseAnonKey: supabasePublishableKey,
  isSupabaseConfigured:
    isValidSupabaseUrl(supabaseUrl) && isSafeBrowserKey(supabasePublishableKey),
};
