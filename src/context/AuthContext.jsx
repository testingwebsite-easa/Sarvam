import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseAuthConfigured, supabase } from '../lib/supabaseClient';
import { adminChangePassword, adminGetMe, adminLogin, adminLogout } from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [supabaseUser, setSupabaseUser] = useState(null);
  const [adminProfile, setAdminProfile] = useState(null);
  const [authProvider, setAuthProvider] = useState(null);

  const syncWithBackend = useCallback(async (accessToken) => {
    try {
      const res = await adminGetMe(accessToken);
      if (res?.authenticated && res?.authorized && res?.user) {
        setAdminProfile(res.user);
        setAuthProvider(res.authProvider || (accessToken ? 'supabase' : 'session'));
        return res.user;
      }
      setAdminProfile(null);
      setAuthProvider(accessToken ? 'supabase' : null);
      return null;
    } catch {
      setAdminProfile(null);
      return null;
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      if (isSupabaseAuthConfigured && supabase) {
        const [{ data: sessionData }, { data: userData, error: userErr }] = await Promise.all([
          supabase.auth.getSession(),
          supabase.auth.getUser(),
        ]);

        const verifiedUser = !userErr ? userData?.user || null : null;
        const activeSession = verifiedUser ? sessionData?.session || null : null;

        if (!verifiedUser && sessionData?.session) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        }

        setSupabaseUser(verifiedUser);
        setSession(activeSession);
        await syncWithBackend(activeSession?.access_token);
        return;
      }

      setSupabaseUser(null);
      setSession(null);
      await syncWithBackend('');
    } finally {
      setLoading(false);
    }
  }, [syncWithBackend]);

  useEffect(() => {
    let active = true;

    async function init() {
      await refreshAuth();
    }
    init();

    if (!isSupabaseAuthConfigured || !supabase) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession || null);
      setSupabaseUser(nextSession?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [refreshAuth]);

  // Keep backend organizer status + CSRF cookie synced whenever Supabase access token changes
  useEffect(() => {
    if (!isSupabaseAuthConfigured || loading) return;
    let active = true;
    const token = session?.access_token || '';
    if (token) {
      syncWithBackend(token);
    } else if (active && authProvider === 'supabase') {
      setAdminProfile(null);
    }
    return () => {
      active = false;
    };
  }, [session?.access_token, authProvider, loading, syncWithBackend]);

  const signInWithEmail = useCallback(
    async ({ email, password }) => {
      if (!isSupabaseAuthConfigured || !supabase) {
        throw new Error('Supabase Auth is not configured on this deployment.');
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: String(email || '').trim(),
        password: String(password || ''),
      });
      if (error) {
        throw new Error(error.message || 'Invalid email or password.');
      }
      setSession(data.session || null);
      setSupabaseUser(data.user || null);
      const profile = await syncWithBackend(data.session?.access_token || '');
      return { user: data.user, session: data.session, adminProfile: profile };
    },
    [syncWithBackend]
  );

  const signUpWithEmail = useCallback(async ({ email, password, fullName }) => {
    if (!isSupabaseAuthConfigured || !supabase) {
      throw new Error('Supabase Auth is not configured on this deployment.');
    }
    const cleanEmail = String(email || '').trim();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: String(password || ''),
      options: {
        data: fullName ? { full_name: String(fullName).trim() } : undefined,
        emailRedirectTo:
          typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined,
      },
    });
    if (error) {
      throw new Error(error.message || 'Unable to create Supabase account.');
    }
    return data;
  }, []);

  const signInWithMagicLink = useCallback(async ({ email }) => {
    if (!isSupabaseAuthConfigured || !supabase) {
      throw new Error('Supabase Auth is not configured on this deployment.');
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: String(email || '').trim(),
      options: {
        emailRedirectTo:
          typeof window !== 'undefined' ? `${window.location.origin}/admin` : undefined,
      },
    });
    if (error) {
      throw new Error(error.message || 'Could not send magic sign-in link.');
    }
    return true;
  }, []);

  const sendPasswordReset = useCallback(async ({ email }) => {
    if (!isSupabaseAuthConfigured || !supabase) {
      throw new Error('Supabase Auth is not configured on this deployment.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(String(email || '').trim(), {
      redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined,
    });
    if (error) {
      throw new Error(error.message || 'Could not send password reset email.');
    }
    return true;
  }, []);

  const signInWithCredentials = useCallback(async ({ username, password }) => {
    const res = await adminLogin({ username, password });
    setAdminProfile(res.user);
    setAuthProvider('session');
    return res;
  }, []);

  const updatePassword = useCallback(
    async ({ currentPassword, newPassword, confirmPassword }) => {
      if (authProvider === 'supabase' && isSupabaseAuthConfigured && supabase && supabaseUser) {
        if (!newPassword || newPassword.length < 8) {
          throw new Error('New password must be at least 8 characters long.');
        }
        if (newPassword !== confirmPassword) {
          throw new Error('New password and confirmation do not match.');
        }
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) {
          throw new Error(error.message || 'Could not update Supabase Auth password.');
        }
        return { message: 'Supabase Auth password updated cleanly.' };
      }

      return adminChangePassword({ currentPassword, newPassword, confirmPassword });
    },
    [authProvider, supabaseUser]
  );

  const signOut = useCallback(async () => {
    if (isSupabaseAuthConfigured && supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    await adminLogout().catch(() => {});
    setSession(null);
    setSupabaseUser(null);
    setAdminProfile(null);
    setAuthProvider(null);
  }, []);

  const value = useMemo(
    () => ({
      loading,
      session,
      supabaseUser,
      adminProfile,
      authProvider,
      supabaseEnabled: isSupabaseAuthConfigured,
      isAuthenticated: Boolean(supabaseUser || adminProfile),
      isOrganizer: Boolean(adminProfile),
      signInWithEmail,
      signUpWithEmail,
      signInWithMagicLink,
      sendPasswordReset,
      signInWithCredentials,
      updatePassword,
      signOut,
      refreshAuth,
    }),
    [
      loading,
      session,
      supabaseUser,
      adminProfile,
      authProvider,
      signInWithEmail,
      signUpWithEmail,
      signInWithMagicLink,
      sendPasswordReset,
      signInWithCredentials,
      updatePassword,
      signOut,
      refreshAuth,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
