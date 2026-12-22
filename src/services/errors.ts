import type { ApiError } from '@/types';

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiError };

export function ok<T>(data: T): ServiceResult<T> {
  return { ok: true, data };
}

export function fail(code: string, message: string, status?: number): ServiceResult<never> {
  return { ok: false, error: { code, message, status } };
}

export function notConfiguredResult(): ServiceResult<never> {
  return fail(
    'SUPABASE_NOT_CONFIGURED',
    'Supabase is not configured in this environment. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.',
    503,
  );
}

/**
 * Normalizes PostgREST, Auth, or unknown runtime errors into safe user-facing messages
 * without leaking SQL statements, internal stack traces, or credentials.
 */
export function normalizeServiceError(err: unknown, fallback = 'Request failed. Please try again.'): ApiError {
  if (err && typeof err === 'object') {
    const maybe = err as { code?: unknown; message?: unknown; status?: unknown };
    const code = typeof maybe.code === 'string' ? maybe.code : 'UNKNOWN_ERROR';
    const rawMsg = typeof maybe.message === 'string' ? maybe.message : '';
    const status = typeof maybe.status === 'number' ? maybe.status : undefined;

    if (code === '42501') {
      return { code, message: 'You do not have permission to perform this action.', status: 403 };
    }
    if (code === '23505') {
      return { code, message: 'This record already exists.', status: 409 };
    }
    if (code === '23503') {
      return { code, message: 'Referenced record could not be found.', status: 400 };
    }
    if (rawMsg && rawMsg.length < 180 && !/select |insert |update |delete |postgres/i.test(rawMsg)) {
      return { code, message: rawMsg, status };
    }
    return { code, message: fallback, status };
  }
  return { code: 'UNKNOWN_ERROR', message: fallback };
}
