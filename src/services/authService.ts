import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import type { UserRole } from '@/types';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface RegisterInput extends AuthCredentials {
  displayName: string;
}

export interface UserProfileRecord {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  created_at: string;
  updated_at: string;
}

const VALID_ROLES = new Set<UserRole>(['super_admin', 'admin', 'moderator', 'user']);

export const GENERIC_LOGIN_ERROR =
  'Invalid email or password. Please check your credentials and try again.';
export const GENERIC_RESET_MESSAGE =
  'If an account exists for that email, a password reset link has been sent.';

function recordSessionFireAndForget(client: ReturnType<typeof getSupabaseClient>): void {
  if (!client) return;
  const userAgent =
    typeof navigator !== 'undefined' ? (navigator.userAgent || '').slice(0, 500) : '';
  const deviceLabel = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Chrome\//.test(userAgent)
      ? 'Chrome'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : 'Browser';

  void Promise.resolve(
    (client as unknown as {
      rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<unknown>;
    }).rpc('record_my_session', {
      p_device_label: deviceLabel,
      p_user_agent: userAgent,
    }),
  ).catch(() => undefined);
}

const AUTH_TIMEOUT_MS = 10_000;

async function withAuthTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out. Please check your internet and try again.`)),
          AUTH_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const authService = {
  async register(input: RegisterInput): Promise<ServiceResult<{ user: User | null; session: Session | null }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    try {
      const { data, error } = await withAuthTimeout(
        client.auth.signUp({
          email: input.email.trim(),
          password: input.password,
          options: {
            emailRedirectTo: `${window.location.origin}/login`,
            data: { display_name: input.displayName.trim() },
          },
        }),
        'Sign up',
      );
      if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to create account.') };
      return ok({ user: data.user, session: data.session });
    } catch (err) {
      return fail('AUTH_TIMEOUT', err instanceof Error ? err.message : 'Sign up timed out.', 408);
    }
  },

  async resendVerification(email: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to resend verification email.') };
    return ok(null);
  },

  async login(credentials: AuthCredentials): Promise<ServiceResult<{ user: User; session: Session }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    try {
      const { data, error } = await withAuthTimeout(
        client.auth.signInWithPassword({
          email: credentials.email.trim(),
          password: credentials.password,
        }),
        'Sign in',
      );
      if (error || !data.user || !data.session) {
        return fail('INVALID_CREDENTIALS', GENERIC_LOGIN_ERROR, 401);
      }
      recordSessionFireAndForget(client);
      return ok({ user: data.user, session: data.session });
    } catch (err) {
      return fail('AUTH_TIMEOUT', err instanceof Error ? err.message : 'Sign in timed out.', 408);
    }
  },

  async signInWithGoogle(redirectTo?: string): Promise<ServiceResult<{ url: string | null }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const safeRedirect =
      redirectTo && redirectTo.startsWith('http')
        ? redirectTo
        : `${window.location.origin}/home`;

    try {
      const { data, error } = await withAuthTimeout(
        client.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: safeRedirect,
            queryParams: { access_type: 'offline', prompt: 'select_account' },
          },
        }),
        'Google sign-in',
      );
      if (error) {
        const raw = (error.message || '').toLowerCase();
        if (raw.includes('provider') && (raw.includes('not enabled') || raw.includes('unsupported'))) {
          return fail(
            'OAUTH_PROVIDER_DISABLED',
            'Google sign-in is not enabled yet on Supabase. Please enable Google under Authentication → Providers → Google, or sign in with email & password.',
            400,
          );
        }
        return { ok: false, error: normalizeServiceError(error, 'Unable to start Google sign-in.') };
      }
      return ok({ url: data.url ?? null });
    } catch (err) {
      return fail('AUTH_TIMEOUT', err instanceof Error ? err.message : 'Google sign-in timed out.', 408);
    }
  },

  async logout(): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.auth.signOut();
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to sign out.') };
    return ok(null);
  },

  async getSession(): Promise<ServiceResult<Session | null>> {
    const client = getSupabaseClient();
    if (!client) return ok(null);

    const { data, error } = await client.auth.getSession();
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to read session.') };
    return ok(data.session);
  },

  async getCurrentUser(): Promise<ServiceResult<User | null>> {
    const client = getSupabaseClient();
    if (!client) return ok(null);

    const { data, error } = await client.auth.getUser();
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load current user.') };
    return ok(data.user);
  },

  /**
   * Fetches the authoritative server-side RBAC role from `public.get_my_role()`.
   * Never trusts client metadata or localStorage. Returns 'user' fail-closed if suspended or unavailable.
   */
  async getMyRole(): Promise<ServiceResult<{ role: UserRole; suspended: boolean }>> {
    const client = getSupabaseClient();
    if (!client) return ok({ role: 'user', suspended: false });

    const { data, error } = await (client as unknown as {
      rpc: (fn: string) => Promise<{ data: string | null; error: unknown }>;
    }).rpc('get_my_role');

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to verify role permissions.') };
    }
    if (data === 'suspended') {
      return ok({ role: 'user', suspended: true });
    }
    const role: UserRole = data && VALID_ROLES.has(data as UserRole) ? (data as UserRole) : 'user';
    return ok({ role, suspended: false });
  },

  async getMyProfile(userId: string): Promise<ServiceResult<UserProfileRecord | null>> {
    const client = getSupabaseClient();
    if (!client) return ok(null);

    const { data, error } = await client
      .from('profiles')
      .select('id, username, display_name, avatar_url, bio, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load profile.') };
    return ok(data);
  },

  async updateMyProfile(input: {
    display_name?: string;
    username?: string;
    bio?: string;
    avatar_url?: string | null;
  }): Promise<ServiceResult<UserProfileRecord>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to update your profile.', 401);
    }

    const { data, error } = await client
      .from('profiles')
      .update(input)
      .eq('id', userData.user.id)
      .select('id, username, display_name, avatar_url, bio, created_at, updated_at')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update profile.') };
    }
    return ok(data);
  },

  async resetPassword(email: string, redirectTo: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to send recovery email.') };
    return ok(null);
  },

  async updatePassword(newPassword: string): Promise<ServiceResult<User>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    if (newPassword.length < 8) {
      return fail('WEAK_PASSWORD', 'Password must be at least 8 characters long.', 400);
    }

    const { data, error } = await client.auth.updateUser({ password: newPassword });
    if (error || !data.user) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update password.') };
    }
    return ok(data.user);
  },

  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): () => void {
    const client = getSupabaseClient();
    if (!client) return () => undefined;

    const { data } = client.auth.onAuthStateChange(callback);
    return () => {
      data.subscription.unsubscribe();
    };
  },
};
