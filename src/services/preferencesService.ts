import type { FontSizePreferenceDb, Json, ThemePreferenceDb } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface FeedDefaultsPrefs {
  default_mode: string;
  autoplay_videos: boolean;
  compact_mode: boolean;
}

export interface ContentPrefs {
  hide_sensitive: boolean;
  muted_keywords: string[];
}

export interface NotificationPrefs {
  likes: boolean;
  comments: boolean;
  replies: boolean;
  follows: boolean;
  solutions: boolean;
  messages: boolean;
  reposts: boolean;
  achievements: boolean;
  reputation: boolean;
  followed_posts: boolean;
}

export interface UserPreferences {
  theme: ThemePreferenceDb;
  language: string;
  font_size: FontSizePreferenceDb;
  reduced_motion: boolean;
  high_contrast: boolean;
  show_online_status: boolean;
  show_read_receipts: boolean;
  allow_message_requests: boolean;
  feed_defaults: FeedDefaultsPrefs;
  content_prefs: ContentPrefs;
  notification_prefs: NotificationPrefs;
  updated_at?: string;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'light',
  language: 'en',
  font_size: 'md',
  reduced_motion: false,
  high_contrast: false,
  show_online_status: true,
  show_read_receipts: true,
  allow_message_requests: true,
  feed_defaults: {
    default_mode: 'for_you',
    autoplay_videos: false,
    compact_mode: false,
  },
  content_prefs: {
    hide_sensitive: false,
    muted_keywords: [],
  },
  notification_prefs: {
    likes: true,
    comments: true,
    replies: true,
    follows: true,
    solutions: true,
    messages: true,
    reposts: true,
    achievements: true,
    reputation: true,
    followed_posts: true,
  },
};

const CACHE_KEY = 'cs_user_preferences_v1';

function mergePrefs(raw?: Partial<Record<string, unknown>> | null): UserPreferences {
  if (!raw) return DEFAULT_USER_PREFERENCES;
  const fd = (raw.feed_defaults ?? {}) as Partial<FeedDefaultsPrefs>;
  const cp = (raw.content_prefs ?? {}) as Partial<ContentPrefs>;
  const np = (raw.notification_prefs ?? {}) as Partial<NotificationPrefs>;

  return {
    theme:
      raw.theme === 'dark' || raw.theme === 'system' || raw.theme === 'light'
        ? raw.theme
        : DEFAULT_USER_PREFERENCES.theme,
    language: typeof raw.language === 'string' && raw.language.trim() ? raw.language.trim() : 'en',
    font_size:
      raw.font_size === 'sm' || raw.font_size === 'md' || raw.font_size === 'lg'
        ? raw.font_size
        : 'md',
    reduced_motion: Boolean(raw.reduced_motion),
    high_contrast: Boolean(raw.high_contrast),
    show_online_status:
      raw.show_online_status === undefined ? true : Boolean(raw.show_online_status),
    show_read_receipts:
      raw.show_read_receipts === undefined ? true : Boolean(raw.show_read_receipts),
    allow_message_requests:
      raw.allow_message_requests === undefined ? true : Boolean(raw.allow_message_requests),
    feed_defaults: {
      default_mode:
        typeof fd.default_mode === 'string'
          ? fd.default_mode
          : DEFAULT_USER_PREFERENCES.feed_defaults.default_mode,
      autoplay_videos: Boolean(fd.autoplay_videos),
      compact_mode: Boolean(fd.compact_mode),
    },
    content_prefs: {
      hide_sensitive: Boolean(cp.hide_sensitive),
      muted_keywords: Array.isArray(cp.muted_keywords)
        ? cp.muted_keywords.filter((x): x is string => typeof x === 'string').slice(0, 50)
        : [],
    },
    notification_prefs: {
      likes: np.likes ?? true,
      comments: np.comments ?? true,
      replies: np.replies ?? true,
      follows: np.follows ?? true,
      solutions: np.solutions ?? true,
      messages: np.messages ?? true,
      reposts: np.reposts ?? true,
      achievements: np.achievements ?? true,
      reputation: np.reputation ?? true,
      followed_posts: np.followed_posts ?? true,
    },
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
  };
}

export function loadCachedPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    return mergePrefs(JSON.parse(raw) as Partial<Record<string, unknown>>);
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

function saveCachedPreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function applyPreferencesToDocument(prefs: Pick<
  UserPreferences,
  'theme' | 'language' | 'font_size' | 'reduced_motion' | 'high_contrast'
>): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.fontSize = prefs.font_size;
  root.dataset.reducedMotion = prefs.reduced_motion ? 'true' : 'false';
  root.dataset.highContrast = prefs.high_contrast ? 'true' : 'false';
  root.lang = prefs.language || 'en';
}

function isMissingM009Error(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === '42P01' ||
    e.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(e.message ?? '')
  );
}

export const preferencesService = {
  DEFAULT_USER_PREFERENCES,
  loadCachedPreferences,
  applyPreferencesToDocument,

  async getPreferences(): Promise<ServiceResult<UserPreferences>> {
    const cached = loadCachedPreferences();
    const client = getSupabaseClient();
    if (!client) return ok(cached);

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return ok(cached);

    const { data, error } = await client
      .from('user_preferences')
      .select('*')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    if (error) {
      if (isMissingM009Error(error)) {
        return ok(cached);
      }
      return { ok: false, error: normalizeServiceError(error, 'Unable to load preferences.') };
    }

    if (!data) {
      return ok(cached);
    }

    const merged = mergePrefs(data as unknown as Record<string, unknown>);
    saveCachedPreferences(merged);
    applyPreferencesToDocument(merged);
    return ok(merged);
  },

  async updatePreferences(
    patch: Partial<{
      theme: ThemePreferenceDb;
      language: string;
      font_size: FontSizePreferenceDb;
      reduced_motion: boolean;
      high_contrast: boolean;
      show_online_status: boolean;
      show_read_receipts: boolean;
      allow_message_requests: boolean;
      feed_defaults: Partial<FeedDefaultsPrefs>;
      content_prefs: Partial<ContentPrefs>;
      notification_prefs: Partial<NotificationPrefs>;
    }>,
  ): Promise<ServiceResult<UserPreferences>> {
    const current = loadCachedPreferences();
    const next: UserPreferences = {
      ...current,
      ...patch,
      feed_defaults: {
        ...current.feed_defaults,
        ...(patch.feed_defaults ?? {}),
      },
      content_prefs: {
        ...current.content_prefs,
        ...(patch.content_prefs ?? {}),
      },
      notification_prefs: {
        ...current.notification_prefs,
        ...(patch.notification_prefs ?? {}),
      },
    };

    saveCachedPreferences(next);
    applyPreferencesToDocument(next);

    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Sign in to sync your preferences across devices.', 401);
    }

    const { data, error } = await client
      .from('user_preferences')
      .upsert(
        {
          user_id: userData.user.id,
          theme: next.theme,
          language: next.language,
          font_size: next.font_size,
          reduced_motion: next.reduced_motion,
          high_contrast: next.high_contrast,
          show_online_status: next.show_online_status,
          show_read_receipts: next.show_read_receipts,
          allow_message_requests: next.allow_message_requests,
          feed_defaults: next.feed_defaults as unknown as Json,
          content_prefs: next.content_prefs as unknown as Json,
          notification_prefs: next.notification_prefs as unknown as Json,
        },
        { onConflict: 'user_id' },
      )
      .select('*')
      .single();

    if (error) {
      if (isMissingM009Error(error)) {
        return fail('MIGRATION_REQUIRED', 'Preference sync requires Supabase Migration 009.', 503);
      }
      return { ok: false, error: normalizeServiceError(error, 'Unable to save preferences.') };
    }

    const merged = mergePrefs(data as unknown as Record<string, unknown>);
    saveCachedPreferences(merged);
    applyPreferencesToDocument(merged);
    return ok(merged);
  },
};
