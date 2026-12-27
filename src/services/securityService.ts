import { getSupabaseClient } from '@/lib/supabase';
import {
  reportServiceHealth,
  summarizeServiceHealth,
  type ServiceHealthEntry,
  type ServiceStatus,
} from '@/lib/reliability';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface UserSessionRecord {
  id: string;
  device_label: string;
  user_agent: string;
  ip_hint: string | null;
  is_revoked: boolean;
  last_active_at: string;
  created_at: string;
}

export interface AuditChainStatus {
  valid: boolean;
  total_entries: number;
  broken_at_id: number | null;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  reset_at: string;
}

export interface ServiceHealthReport {
  overall: ServiceStatus;
  total: number;
  healthy: number;
  degraded: number;
  offline: number;
  services: ServiceHealthEntry[];
  checked_at: string;
}

interface RpcClient {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: unknown }>;
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Unknown device';
  const ua = navigator.userAgent || '';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua)
      ? 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad|iPod/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Device';
  return `${browser} on ${os}`;
}

export const securityService = {
  async recordMySession(deviceLabel?: string): Promise<ServiceResult<string | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const label = (deviceLabel?.trim() || detectDeviceLabel()).slice(0, 120);
    const userAgent =
      typeof navigator !== 'undefined' ? (navigator.userAgent || '').slice(0, 500) : '';

    const { data, error } = await (client as unknown as RpcClient).rpc('record_my_session', {
      p_device_label: label,
      p_user_agent: userAgent,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to record session.') };
    }
    return ok(typeof data === 'string' ? data : null);
  },

  async listMySessions(): Promise<ServiceResult<UserSessionRecord[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as RpcClient).rpc('list_my_sessions');
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load active sessions.') };
    }
    return ok(Array.isArray(data) ? (data as UserSessionRecord[]) : []);
  },

  async revokeMySession(sessionId: string): Promise<ServiceResult<boolean>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    if (!sessionId.trim()) {
      return fail('INVALID_SESSION_ID', 'Session ID is required.', 400);
    }

    const { data, error } = await (client as unknown as RpcClient).rpc('revoke_my_session', {
      p_session_id: sessionId.trim(),
    });
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to revoke session.') };
    }
    return ok(Boolean(data));
  },

  async revokeOtherSessions(): Promise<ServiceResult<number>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as RpcClient).rpc('revoke_other_sessions');
    if (error) {
      return {
        ok: false,
        error: normalizeServiceError(error, 'Unable to revoke other sessions.'),
      };
    }
    return ok(typeof data === 'number' ? data : 0);
  },

  async verifyAuditChain(): Promise<ServiceResult<AuditChainStatus>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as RpcClient).rpc('verify_audit_chain');
    if (error) {
      return {
        ok: false,
        error: normalizeServiceError(error, 'Unable to verify audit log chain.'),
      };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (row && typeof row === 'object') {
      const parsed = row as Partial<AuditChainStatus>;
      return ok({
        valid: Boolean(parsed.valid),
        total_entries: typeof parsed.total_entries === 'number' ? parsed.total_entries : 0,
        broken_at_id: typeof parsed.broken_at_id === 'number' ? parsed.broken_at_id : null,
      });
    }
    return ok({ valid: true, total_entries: 0, broken_at_id: null });
  },

  async checkRateLimit(
    action: string,
    maxCount: number,
    windowSeconds: number,
  ): Promise<ServiceResult<RateLimitResult>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as RpcClient).rpc('check_rate_limit', {
      p_action: action,
      p_max_count: maxCount,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Rate limit check failed.') };
    }

    const row = (Array.isArray(data) ? data[0] : data) as Partial<RateLimitResult> | null;
    if (!row || typeof row !== 'object') {
      return ok({
        allowed: true,
        remaining: Math.max(0, maxCount),
        reset_at: new Date(Date.now() + windowSeconds * 1000).toISOString(),
      });
    }
    return ok({
      allowed: Boolean(row.allowed),
      remaining: typeof row.remaining === 'number' ? row.remaining : 0,
      reset_at:
        typeof row.reset_at === 'string'
          ? row.reset_at
          : new Date(Date.now() + windowSeconds * 1000).toISOString(),
    });
  },

  async logAdminGatewayEvent(
    eventType: string,
    meta: Record<string, unknown> = {},
  ): Promise<ServiceResult<number | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as RpcClient).rpc('append_audit_event', {
      p_action: eventType.slice(0, 120),
      p_entity_type: 'admin_gateway',
      p_entity_id: null,
      p_metadata: meta,
    });
    if (error) {
      return {
        ok: false,
        error: normalizeServiceError(error, 'Unable to record admin gateway event.'),
      };
    }
    return ok(typeof data === 'number' ? data : null);
  },

  async getServiceHealthReport(): Promise<ServiceResult<ServiceHealthReport>> {
    const client = getSupabaseClient();
    if (!client) {
      reportServiceHealth('supabase', 'offline', { detail: 'Supabase not configured.' });
    } else {
      const started = performance.now();
      try {
        const { error } = await client.from('categories').select('id').limit(1);
        const latencyMs = Math.round(performance.now() - started);
        if (error) {
          reportServiceHealth('supabase', 'degraded', {
            latencyMs,
            detail: error.message || 'Database ping returned an error.',
          });
        } else {
          reportServiceHealth('supabase', 'healthy', { latencyMs });
        }
      } catch {
        reportServiceHealth('supabase', 'offline', {
          latencyMs: Math.round(performance.now() - started),
          detail: 'Unable to reach Supabase endpoint.',
        });
      }
    }

    reportServiceHealth('web-crypto', globalThis.crypto?.subtle ? 'healthy' : 'degraded');

    const summary = summarizeServiceHealth();
    return ok({
      ...summary,
      checked_at: new Date().toISOString(),
    });
  },
};
