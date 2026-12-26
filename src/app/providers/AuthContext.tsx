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
  isConfigured: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [role, setRole] = useState<UserRole>('user');
  const [isSuspended, setIsSuspended] = useState(false);
  const [loading, setLoading] = useState<boolean>(envConfig.isSupabaseConfigured);

  const loadAccountState = useCallback(async (nextUser: User | null) => {
    if (!nextUser) {
      setProfile(null);
      setRole('user');
      setIsSuspended(false);
      return;
    }

    const [profileRes, roleRes] = await Promise.all([
      authService.getMyProfile(nextUser.id),
      authService.getMyRole(),
    ]);

    if (profileRes.ok) {
      setProfile(profileRes.data);
    }
    if (roleRes.ok) {
      setRole(roleRes.data.role);
      setIsSuspended(roleRes.data.suspended);
    } else {
      // Fail-closed: if server role verification fails, downgrade UI privileges to 'user'.
      setRole('user');
      setIsSuspended(false);
    }
  }, []);

  useEffect(() => {
    if (!envConfig.isSupabaseConfigured) {
      return;
    }

    let mounted = true;

    void authService.getSession().then(async (res) => {
      if (!mounted) return;
      if (res.ok) {
        const nextSession = res.data;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        await loadAccountState(nextSession?.user ?? null);
      }
      if (mounted) setLoading(false);
    });

    const unsubscribe = authService.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void loadAccountState(nextSession?.user ?? null).finally(() => {
        if (mounted) setLoading(false);
      });
    });

    return () => {
      mounted = false;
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
    setRole('user');
    setIsSuspended(false);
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
        isConfigured: envConfig.isSupabaseConfigured,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
