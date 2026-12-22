import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface RegisterInput extends AuthCredentials {
  displayName: string;
}

export const authService = {
  async register(input: RegisterInput): Promise<ServiceResult<{ user: User | null; session: Session | null }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: {
        data: { display_name: input.displayName.trim() },
      },
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to create account.') };
    return ok({ user: data.user, session: data.session });
  },

  async login(credentials: AuthCredentials): Promise<ServiceResult<{ user: User; session: Session }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.auth.signInWithPassword({
      email: credentials.email.trim(),
      password: credentials.password,
    });
    if (error || !data.user || !data.session) {
      return { ok: false, error: normalizeServiceError(error, 'Invalid email or password.') };
    }
    return ok({ user: data.user, session: data.session });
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
