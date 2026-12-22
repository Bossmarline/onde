import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { envConfig } from './env';

let cachedClient: SupabaseClient<Database> | null = null;

/**
 * Returns the singleton Supabase browser client when public environment variables
 * (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`) are configured.
 *
 * Returns `null` instead of crashing or mocking data when credentials are absent.
 */
export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (!envConfig.isSupabaseConfigured) {
    return null;
  }

  if (!cachedClient) {
    cachedClient = createClient<Database>(
      envConfig.supabaseUrl,
      envConfig.supabaseAnonKey,
      {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
          flowType: 'pkce',
        },
      },
    );
  }

  return cachedClient;
}

export const supabase = getSupabaseClient();
export { envConfig } from './env';
