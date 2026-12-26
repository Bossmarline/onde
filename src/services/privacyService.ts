import type { Json } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface SafetyUserSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

export interface MfaFactorSummary {
  id: string;
  friendly_name?: string;
  factor_type: string;
  status: string;
  created_at?: string;
}

export interface TotpEnrollmentResult {
  id: string;
  qr_code: string;
  secret: string;
  uri: string;
}

function isMissingM009Error(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === '42P01' ||
    e.code === '42883' ||
    e.code === 'PGRST202' ||
    e.code === 'PGRST205' ||
    /does not exist|could not find the function|schema cache/i.test(e.message ?? '')
  );
}

function migrationMissingError() {
  return fail('MIGRATION_REQUIRED', 'Safety and privacy controls require Supabase Migration 009.', 503);
}

export function downloadJsonExport(payload: unknown, filename = 'crowdsolve-personal-data.json'): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const privacyService = {
  downloadJsonExport,

  async listBlockedUsers(): Promise<ServiceResult<SafetyUserSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { data, error } = await client
      .from('user_blocks')
      .select('created_at, profiles:blocked_id(id, username, display_name, avatar_url)')
      .eq('blocker_id', userData.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load blocked users.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      created_at: string;
      profiles?: { id: string; username: string; display_name: string; avatar_url: string | null } | null;
    }>;

    return ok(
      rows.flatMap((r) =>
        r.profiles
          ? [
              {
                id: r.profiles.id,
                username: r.profiles.username,
                display_name: r.profiles.display_name,
                avatar_url: r.profiles.avatar_url,
                created_at: r.created_at,
              },
            ]
          : [],
      ),
    );
  },

  async blockUser(targetUserId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);
    if (userData.user.id === targetUserId) return fail('INVALID_TARGET', 'You cannot block yourself.', 400);

    const { error } = await client.from('user_blocks').upsert(
      { blocker_id: userData.user.id, blocked_id: targetUserId },
      { onConflict: 'blocker_id,blocked_id' },
    );

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to block user.') };
    }
    return ok(null);
  },

  async unblockUser(targetUserId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { error } = await client
      .from('user_blocks')
      .delete()
      .eq('blocker_id', userData.user.id)
      .eq('blocked_id', targetUserId);

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to unblock user.') };
    }
    return ok(null);
  },

  async listMutedUsers(): Promise<ServiceResult<SafetyUserSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { data, error } = await client
      .from('user_mutes')
      .select('created_at, profiles:muted_id(id, username, display_name, avatar_url)')
      .eq('muter_id', userData.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load muted users.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      created_at: string;
      profiles?: { id: string; username: string; display_name: string; avatar_url: string | null } | null;
    }>;

    return ok(
      rows.flatMap((r) =>
        r.profiles
          ? [
              {
                id: r.profiles.id,
                username: r.profiles.username,
                display_name: r.profiles.display_name,
                avatar_url: r.profiles.avatar_url,
                created_at: r.created_at,
              },
            ]
          : [],
      ),
    );
  },

  async muteUser(targetUserId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);
    if (userData.user.id === targetUserId) return fail('INVALID_TARGET', 'You cannot mute yourself.', 400);

    const { error } = await client.from('user_mutes').upsert(
      { muter_id: userData.user.id, muted_id: targetUserId },
      { onConflict: 'muter_id,muted_id' },
    );

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to mute user.') };
    }
    return ok(null);
  },

  async unmuteUser(targetUserId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { error } = await client
      .from('user_mutes')
      .delete()
      .eq('muter_id', userData.user.id)
      .eq('muted_id', targetUserId);

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to unmute user.') };
    }
    return ok(null);
  },

  async toggleHideComment(commentId: string): Promise<ServiceResult<boolean>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('toggle_hide_comment', {
      p_comment_id: commentId,
    });
    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to hide or unhide comment.') };
    }
    return ok(Boolean(data));
  },

  async updatePassword(newPassword: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    if (newPassword.length < 8) {
      return fail('WEAK_PASSWORD', 'Password must be at least 8 characters long.', 400);
    }

    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update password.') };
    }
    return ok(null);
  },

  async listMfaFactors(): Promise<ServiceResult<MfaFactorSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.auth.mfa.listFactors();
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load two-factor factors.') };
    }

    const all = [...(data?.totp ?? []), ...(data?.phone ?? [])];
    return ok(
      all.map((f) => ({
        id: f.id,
        friendly_name: f.friendly_name,
        factor_type: f.factor_type,
        status: f.status,
        created_at: f.created_at,
      })),
    );
  },

  async enrollTotpMfa(friendlyName = 'CrowdSolve Authenticator'): Promise<ServiceResult<TotpEnrollmentResult>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName,
    });
    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to start two-factor setup.') };
    }
    return ok({
      id: data.id,
      qr_code: data.totp.qr_code,
      secret: data.totp.secret,
      uri: data.totp.uri,
    });
  },

  async verifyTotpMfa(factorId: string, code: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const cleanCode = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      return fail('INVALID_CODE', 'Enter the 6-digit code from your authenticator app.', 400);
    }

    const { data: challenge, error: chErr } = await client.auth.mfa.challenge({ factorId });
    if (chErr || !challenge) {
      return { ok: false, error: normalizeServiceError(chErr, 'Unable to create MFA challenge.') };
    }

    const { error: verErr } = await client.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: cleanCode,
    });
    if (verErr) {
      return { ok: false, error: normalizeServiceError(verErr, 'Invalid verification code.') };
    }
    return ok(null);
  },

  async unenrollMfaFactor(factorId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.auth.mfa.unenroll({ factorId });
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to remove MFA factor.') };
    }
    return ok(null);
  },

  async signOutAllDevices(): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.auth.signOut({ scope: 'global' });
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to sign out all devices.') };
    }
    return ok(null);
  },

  async getCurrentSessionSummary(): Promise<ServiceResult<{
    userId: string;
    email: string | null;
    provider: string;
    expiresAt: number | null;
    lastSignInAt: string | null;
  } | null>> {
    const client = getSupabaseClient();
    if (!client) return ok(null);

    const { data, error } = await client.auth.getSession();
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to read session info.') };
    }
    const session = data.session;
    if (!session) return ok(null);
    return ok({
      userId: session.user.id,
      email: session.user.email ?? null,
      provider: String(session.user.app_metadata?.provider ?? 'email'),
      expiresAt: session.expires_at ?? null,
      lastSignInAt: session.user.last_sign_in_at ?? null,
    });
  },

  async exportMyPersonalData(): Promise<ServiceResult<Json>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('export_my_personal_data');
    if (error || data === null) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to export personal data.') };
    }
    return ok(data);
  },

  async deactivateMyAccount(): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.rpc('deactivate_my_account');
    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to deactivate account.') };
    }
    await client.auth.signOut();
    return ok(null);
  },
};
