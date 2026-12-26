import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_USER_PREFERENCES,
  applyPreferencesToDocument,
  loadCachedPreferences,
  preferencesService,
  type UserPreferences,
} from '@/services/preferencesService';
import { applyDocumentLocale, normalizeLocale } from '@/lib/i18n';
import { useAuth } from '@/hooks/useAuth';

export interface PreferencesContextValue {
  preferences: UserPreferences;
  loading: boolean;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<boolean>;
  refreshPreferences: () => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function mergePreferencePatch(
  base: UserPreferences,
  patch: Partial<UserPreferences>,
): UserPreferences {
  return {
    ...base,
    ...patch,
    feed_defaults: {
      ...base.feed_defaults,
      ...(patch.feed_defaults ?? {}),
    },
    content_prefs: {
      ...base.content_prefs,
      ...(patch.content_prefs ?? {}),
    },
    notification_prefs: {
      ...base.notification_prefs,
      ...(patch.notification_prefs ?? {}),
    },
  };
}

function syncDocumentPreferences(prefs: UserPreferences): void {
  applyPreferencesToDocument(prefs);
  applyDocumentLocale(normalizeLocale(prefs.language));
}

// Apply cached theme/locale/accessibility attributes immediately on module load to minimize paint flash.
if (typeof document !== 'undefined') {
  syncDocumentPreferences(loadCachedPreferences());
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadCachedPreferences());
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    syncDocumentPreferences(preferences);
  }, [preferences]);

  const refreshPreferences = useCallback(async () => {
    if (!user) {
      const cached = loadCachedPreferences();
      setPreferences(cached);
      syncDocumentPreferences(cached);
      return;
    }

    setLoading(true);
    try {
      const res = await preferencesService.getPreferences();
      if (res.ok) {
        setPreferences(res.data);
        syncDocumentPreferences(res.data);
      }
    } catch {
      // Ignore gracefully if migration 009 has not been applied yet.
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadRemote = async () => {
      try {
        const res = await preferencesService.getPreferences();
        if (!active) return;
        if (res.ok) {
          setPreferences(res.data);
          syncDocumentPreferences(res.data);
        }
      } catch {
        // Keep cached preferences gracefully when offline or pre-M009.
      }
    };

    void loadRemote();
    return () => {
      active = false;
    };
  }, [user]);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>): Promise<boolean> => {
      let nextSnapshot: UserPreferences | null = null;
      setPreferences((prev) => {
        const next = mergePreferencePatch(prev, patch);
        nextSnapshot = next;
        syncDocumentPreferences(next);
        return next;
      });

      const res = await preferencesService.updatePreferences(patch);
      if (!user) {
        // Signed-out guests persist preferences in localStorage only.
        return true;
      }

      if (res.ok) {
        setPreferences(res.data);
        syncDocumentPreferences(res.data);
        return true;
      }

      if (res.error.code === 'MIGRATION_REQUIRED' && nextSnapshot) {
        // Preserve local visual preference when M009 is not yet applied on the remote DB.
        return false;
      }

      return false;
    },
    [user],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      loading,
      updatePreferences,
      refreshPreferences,
    }),
    [preferences, loading, updatePreferences, refreshPreferences],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

const FALLBACK_PREFERENCES_VALUE: PreferencesContextValue = {
  preferences: DEFAULT_USER_PREFERENCES,
  loading: false,
  updatePreferences: async (patch) => {
    const res = await preferencesService.updatePreferences(patch);
    if (res.ok) {
      syncDocumentPreferences(res.data);
      return true;
    }
    return false;
  },
  refreshPreferences: async () => undefined,
};

// eslint-disable-next-line react-refresh/only-export-components
export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  return ctx ?? FALLBACK_PREFERENCES_VALUE;
}
