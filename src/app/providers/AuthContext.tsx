import { createContext, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { UserRole } from '@/types';
import { envConfig } from '@/lib/supabase';
import { authService, type UserProfileRecord } from '@/services';

export const OWNER_SUPER_ADMIN_EMAIL = 'ekanshtwr@gmail.com';

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfileRecord | null;
  role: UserRole;
  isSuspended: boolean;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  isOwnerSuperAdmin: boolean;
  isAdmin: boolean;
  isModeratorOrAdmin: boolean;
  loading: boolean;
  roleLoading: boolean;
  isConfigured: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextValue | null>(null);

const PROFILE_CACHE_KEY = 'cs_cached_profile_v1';

function readCachedProfile(userId: string): UserProfileRecord | null {
  try {
    const raw = sessionStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfileRecord;
    return parsed && parsed.id === userId ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedProfile(profile: UserProfileRecord | null): void {
  try {
    if (!profile) {
      sessionStorage.removeItem(PROFILE_CACHE_KEY);
    } else {
      sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    }
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [role, setRole] = useState<UserRole>('user');
  const [isSuspended, setIsSuspended] = useState(false);
  const [loading, setLoading] = useState<boolean>(envConfig.isSupabaseConfigured);
  const [roleLoading, setRoleLoading] = useState<boolean>(envConfig.isSupabaseConfigured);

  const loadAccountState = useCallback(async (nextUser: User | null) => {
    if (!nextUser) {
      setProfile(null);
      writeCachedProfile(null);
      setRole('user');
      setIsSuspended(false);
      setRoleLoading(false);
      return;
    }

    setRoleLoading(true);
    try {
      const [profileRes, roleRes] = await Promise.all([
        authService.getMyProfile(nextUser.id),
        authService.getMyRole(),
      ]);

      if (profileRes.ok) {
        setProfile(profileRes.data);
        writeCachedProfile(profileRes.data);
      }
      if (roleRes.ok) {
        setRole(roleRes.data.role);
        setIsSuspended(roleRes.data.suspended);
      } else {
        // Fail-closed: if server role verification fails, downgrade UI privileges to 'user'.
        setRole('user');
        setIsSuspended(false);
      }
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!envConfig.isSupabaseConfigured) {
      return;
    }

    let mounted = true;
    let callbackResolved = false;

    const params = new URLSearchParams(window.location.search);
    const hasPkceCode = params.has('code');
    const hasHashToken = window.location.hash.includes('access_token=');
    const hasOAuthCallback = hasPkceCode || hasHashToken;

    let callbackSafetyTimer: ReturnType<typeof setTimeout> | undefined;
    if (hasOAuthCallback) {
      // Never hang forever if an OAuth callback code is expired/invalid
      callbackSafetyTimer = setTimeout(() => {
        if (mounted && !callbackResolved) {
          callbackResolved = true;
          setRoleLoading(false);
          setLoading(false);
        }
      }, 8000);
    }

    const applySession = (nextSession: Session | null, keepLoadingForCallback = false) => {
      if (!mounted) return;
      const nextUser = nextSession?.user ?? null;
      setSession(nextSession);
      setUser(nextUser);
      if (nextUser) {
        callbackResolved = true;
        if (callbackSafetyTimer) clearTimeout(callbackSafetyTimer);
        const cached = readCachedProfile(nextUser.id);
        if (cached) setProfile(cached);
        setRoleLoading(true);
        setLoading(false);
        void loadAccountState(nextUser);
        if (hasPkceCode && window.location.search.includes('code=')) {
          const clean = new URL(window.location.href);
          clean.searchParams.delete('code');
          window.history.replaceState({}, document.title, clean.pathname + clean.search + clean.hash);
        }
      } else if (!keepLoadingForCallback) {
        writeCachedProfile(null);
        setRoleLoading(false);
        setLoading(false);
        void loadAccountState(null);
      }
    };

    void authService.getSession().then((res) => {
      if (!mounted) return;
      if (res.ok) {
        const nextSession = res.data;
        // Wait for Supabase's OAuth code/hash exchange instead of kicking to /login
        applySession(nextSession, hasOAuthCallback && !nextSession && !callbackResolved);
      } else if (!hasOAuthCallback) {
        setRoleLoading(false);
        setLoading(false);
      }
    });

    const unsubscribe = authService.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        applySession(nextSession, false);
        return;
      }
      if (event === 'SIGNED_OUT') {
        callbackResolved = true;
        applySession(null, false);
        return;
      }
      // On INITIAL_SESSION during an active OAuth callback, keep loading until SIGNED_IN arrives
      applySession(nextSession, hasOAuthCallback && !nextSession && !callbackResolved);
    });

    return () => {
      mounted = false;
      if (callbackSafetyTimer) clearTimeout(callbackSafetyTimer);
      unsubscribe();
    };
  }, [loadAccountState]);

  const refreshProfile = useCallback(async () => {
    await loadAccountState(user);
  }, [loadAccountState, user]);

  const signOut = useCallback(async () => {
    await authService.logout();
    setSession(null);
    setUser(null);
    setProfile(null);
    writeCachedProfile(null);
    setRole('user');
    setIsSuspended(false);
    setRoleLoading(false);
  }, []);

  const isAuthenticated = Boolean(user && session && !isSuspended);
  const isSuperAdmin = isAuthenticated && role === 'super_admin';
  const isOwnerSuperAdmin =
    isSuperAdmin && (user?.email ?? '').trim().toLowerCase() === OWNER_SUPER_ADMIN_EMAIL;
  const isAdmin = isAuthenticated && (role === 'super_admin' || role === 'admin');
  const isModeratorOrAdmin =
    isAuthenticated && (role === 'super_admin' || role === 'admin' || role === 'moderator');

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        role,
        isSuspended,
        isAuthenticated,
        isSuperAdmin,
        isOwnerSuperAdmin,
        isAdmin,
        isModeratorOrAdmin,
        loading,
        roleLoading,
        isConfigured: envConfig.isSupabaseConfigured,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
