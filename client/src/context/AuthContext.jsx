import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabaseClient.js';
import { fetchCurrentUserProfile } from '../services/newsroomApi.js';
import { clientEnv } from '../utils/env.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(clientEnv.isSupabaseConfigured);
  const [authError, setAuthError] = useState(null);
  const lastProfileUserIdRef = useRef(null);
  const signUpInFlightRef = useRef(false);
  const resendInFlightRef = useRef(false);

  const loadProfile = useCallback(async (activeSession) => {
    if (!activeSession?.user?.id) {
      lastProfileUserIdRef.current = null;
      setProfile(null);
      return;
    }

    if (lastProfileUserIdRef.current === activeSession.user.id) {
      return;
    }
    lastProfileUserIdRef.current = activeSession.user.id;

    try {
      const serverProfile = await fetchCurrentUserProfile();
      setProfile(serverProfile);
      setAuthError(null);
    } catch {
      if (supabase && activeSession.user) {
        const { data } = await supabase
          .from('profiles')
          .select('id, full_name, email, role')
          .eq('id', activeSession.user.id)
          .maybeSingle();
        setProfile(
          data || {
            id: activeSession.user.id,
            full_name:
              activeSession.user.user_metadata?.full_name || activeSession.user.email,
            email: activeSession.user.email,
            role: 'editor',
          }
        );
      }
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthError(error.message);
      }
      setSession(data?.session || null);
      await loadProfile(data?.session || null);
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (event === 'INITIAL_SESSION') return;
      if (event === 'SIGNED_OUT') {
        lastProfileUserIdRef.current = null;
      }
      setSession(nextSession);
      await loadProfile(nextSession);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = async ({ email, password }) => {
    if (!supabase) {
      throw new Error('Supabase client is not configured. Check client/.env.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  };

  const signUp = async ({ fullName, email, password }) => {
    if (!supabase) {
      throw new Error('Supabase client is not configured. Check client/.env.');
    }
    if (signUpInFlightRef.current) {
      throw new Error('Sign-up request is already in progress. Please wait.');
    }
    signUpInFlightRef.current = true;
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            full_name: fullName,
          },
        },
      });
      if (error) throw error;
      return data;
    } finally {
      signUpInFlightRef.current = false;
    }
  };

  const resendConfirmation = async ({ email }) => {
    if (!supabase) {
      throw new Error('Supabase client is not configured. Check client/.env.');
    }
    if (resendInFlightRef.current) {
      throw new Error('Confirmation email request is already in progress. Please wait.');
    }
    resendInFlightRef.current = true;
    try {
      const { data, error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) throw error;
      return data;
    } finally {
      resendInFlightRef.current = false;
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    lastProfileUserIdRef.current = null;
    setSession(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        authConfigured: clientEnv.isSupabaseConfigured,
        session,
        user: session?.user || null,
        profile,
        loading,
        authError,
        signIn,
        signUp,
        resendConfirmation,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
