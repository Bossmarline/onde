import { Database } from 'lucide-react';
import { envConfig } from '@/lib/supabase';
import { Badge } from '@/components/ui';

/**
 * Displays an honest, non-blocking configuration indicator when Supabase
 * environment variables have not yet been connected in this environment.
 */
export function SupabaseStatusBadge() {
  if (envConfig.isSupabaseConfigured) {
    return (
      <Badge tone="green">
        <Database className="h-3 w-3" aria-hidden="true" />
        Supabase configured
      </Badge>
    );
  }

  return (
    <Badge tone="amber" title="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local">
      <Database className="h-3 w-3" aria-hidden="true" />
      Backend pending env setup
    </Badge>
  );
}
