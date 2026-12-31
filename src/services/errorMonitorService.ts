import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type ErrorSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface AdminErrorLogRow {
  id: string;
  source: string;
  severity: ErrorSeverity;
  message: string;
  route: string | null;
  fingerprint: string | null;
  occurrence_count: number;
  is_resolved: boolean;
  metadata: Record<string, unknown>;
  user_id: string | null;
  username: string;
  created_at: string;
  last_seen_at: string;
  resolved_at: string | null;
}

const recentSent = new Map<string, number>();
let listenersInstalled = false;

function scrubText(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/gi, '[REDACTED_KEY]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_JWT]')
    .slice(0, 1800);
}

function makeFingerprint(source: string, message: string, route: string): string {
  const normalized = `${source}:${route}:${message}`
    .toLowerCase()
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>')
    .replace(/\d+/g, '#')
    .slice(0, 120);
  return normalized;
}

type RawRpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
};

export const errorMonitorService = {
  async reportClientError(input: {
    source: string;
    severity?: ErrorSeverity;
    message: string;
    stack?: string;
    componentStack?: string;
    extra?: Record<string, unknown>;
  }): Promise<void> {
    if (typeof window === 'undefined') return;
    const cleanMsg = scrubText(input.message || 'Unknown client error');
    const route = window.location.pathname || '/';
    const fp = makeFingerprint(input.source, cleanMsg, route);

    // Local throttle: ignore same error fingerprint within 60 seconds in this tab
    const last = recentSent.get(fp) ?? 0;
    if (Date.now() - last < 60_000) return;
    recentSent.set(fp, Date.now());

    // Ignore benign browser extension / ResizeObserver noise
    if (/ResizeObserver loop|Script error\.?$/i.test(cleanMsg)) return;

    const client = getSupabaseClient();
    if (!client) return;

    try {
      const raw = client as unknown as RawRpcClient;
      await raw.rpc('log_client_error', {
        p_source: input.source.slice(0, 60),
        p_severity: input.severity ?? 'error',
        p_message: cleanMsg,
        p_route: route,
        p_fingerprint: fp,
        p_metadata: {
          stack: input.stack ? scrubText(input.stack).slice(0, 1000) : undefined,
          componentStack: input.componentStack ? scrubText(input.componentStack).slice(0, 800) : undefined,
          userAgent: navigator.userAgent.slice(0, 200),
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          online: navigator.onLine,
          ...input.extra,
        },
      });
    } catch {
      // Never throw from the error monitor itself
    }
  },

  installGlobalListeners(): void {
    if (typeof window === 'undefined' || listenersInstalled) return;
    listenersInstalled = true;

    window.addEventListener('error', (event) => {
      const msg = event.message || event.error?.message || 'Uncaught window error';
      void this.reportClientError({
        source: 'window.error',
        severity: 'error',
        message: msg,
        stack: event.error instanceof Error ? event.error.stack : undefined,
        extra: {
          filename: event.filename || undefined,
          lineno: event.lineno || undefined,
          colno: event.colno || undefined,
        },
      });
    });

    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      const msg =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
            ? reason
            : 'Unhandled promise rejection';
      void this.reportClientError({
        source: 'unhandledrejection',
        severity: 'error',
        message: msg,
        stack: reason instanceof Error ? reason.stack : undefined,
      });
    });
  },

  async adminListErrors(options?: {
    resolved?: boolean | null;
    limit?: number;
  }): Promise<ServiceResult<AdminErrorLogRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawRpcClient;
    const { data, error } = await raw.rpc('admin_list_error_logs', {
      p_resolved: options?.resolved ?? null,
      p_limit: options?.limit ?? 100,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load error logs.') };
    }
    return ok((data as AdminErrorLogRow[] | null) ?? []);
  },

  async adminResolveError(id: string, resolved = true): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawRpcClient;
    const { data, error } = await raw.rpc('admin_resolve_error_log', {
      p_id: id,
      p_resolved: resolved,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update error status.') };
    }
    return ok(data);
  },
};

/**
 * Formats an error log row into a compact diagnostic snippet the owner can paste
 * directly into Antigravity for fast debugging.
 */
export function formatErrorDiagnostic(row: AdminErrorLogRow): string {
  const stack = typeof row.metadata?.stack === 'string' ? row.metadata.stack : '';
  const compStack = typeof row.metadata?.componentStack === 'string' ? row.metadata.componentStack : '';
  const viewport = typeof row.metadata?.viewport === 'string' ? row.metadata.viewport : 'unknown';
  const ua = typeof row.metadata?.userAgent === 'string' ? row.metadata.userAgent : 'unknown';
  const filename = typeof row.metadata?.filename === 'string' ? row.metadata.filename : '';
  const lineno = row.metadata?.lineno;
  const colno = row.metadata?.colno;
  const online = typeof row.metadata?.online === 'boolean' ? (row.metadata.online ? 'online' : 'offline') : '';
  const fileLoc = filename
    ? `${filename}${lineno ? `:${String(lineno)}` : ''}${colno ? `:${String(colno)}` : ''}`
    : '';

  return [
    `Please fix this CrowdSolve bug:`,
    `[CrowdSolve Bug Report #${row.id.slice(0, 8)}]`,
    `Source: ${row.source} | Severity: ${row.severity} | Seen: ${row.occurrence_count}x | Status: ${row.is_resolved ? 'resolved' : 'open'}`,
    `Route: ${row.route ?? 'unknown'} | User: @${row.username}`,
    `Viewport: ${viewport}${online ? ` (${online})` : ''} | Browser: ${ua}`,
    `First Seen: ${row.created_at} | Last Seen: ${row.last_seen_at}`,
    fileLoc ? `Location: ${fileLoc}` : '',
    `Message: ${row.message}`,
    stack ? `Stack:\n${stack}` : '',
    compStack ? `Component Stack:\n${compStack}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function formatAllErrorsDiagnostic(rows: AdminErrorLogRow[]): string {
  if (rows.length === 0) return 'No errors to report.';
  const header = `Please fix these ${rows.length} CrowdSolve bug(s)/crash(es):\n`;
  return header + '\n---\n' + rows.map((r) => formatErrorDiagnostic(r)).join('\n\n---\n');
}
