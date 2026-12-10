import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { getSupabaseClient } from '../lib/supabaseClient';
import { familyService } from './familyService';
import { applyFamilyTheme } from './theme';
import type { Profile } from './types';

interface FamilyContextValue {
  currentUser: Profile | null;
  loadingAuth: boolean;
  isDemoMode: boolean;
  signIn: (
    email: string,
    password: string,
  ) => Promise<{ user: Profile | null; error: string | null }>;
  signUp: (
    email: string,
    password: string,
    username?: string,
  ) => Promise<{
    user: Profile | null;
    hasSession: boolean;
    error: string | null;
  }>;
  demoSignIn: (profileId: string) => Promise<Profile | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<Profile | null>;
  setCurrentUser: (user: Profile | null) => void;
}

const FamilyContext = createContext<FamilyContextValue | null>(null);

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    applyFamilyTheme();
  }, []);

  useEffect(() => {
    let mounted = true;

    familyService.initSession().then((profile) => {
      if (!mounted) return;
      setCurrentUser(profile);
      setLoadingAuth(false);
    });

    const client = getSupabaseClient();
    if (!client) {
      return () => {
        mounted = false;
      };
    }

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        familyService.getCurrentProfile().then((p) => {
          if (mounted) setCurrentUser(p);
        });
      } else {
        setCurrentUser(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await familyService.signIn(email, password);
    if (!res.error && res.user) {
      setCurrentUser(res.user);
    }
    return res;
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, username?: string) => {
      const res = await familyService.signUp(email, password, username);
      if (!res.error && res.hasSession && res.user) {
        setCurrentUser(res.user);
      }
      return res;
    },
    [],
  );

  const demoSignIn = useCallback(async (profileId: string) => {
    const user = await familyService.demoSignIn(profileId);
    setCurrentUser(user);
    return user;
  }, []);

  const signOut = useCallback(async () => {
    await familyService.signOut();
    setCurrentUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await familyService.getCurrentProfile();
    setCurrentUser(profile);
    return profile;
  }, []);

  return (
    <FamilyContext.Provider
      value={{
        currentUser,
        loadingAuth,
        isDemoMode: familyService.isDemoMode,
        signIn,
        signUp,
        demoSignIn,
        signOut,
        refreshProfile,
        setCurrentUser,
      }}
    >
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily(): FamilyContextValue {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error('useFamily must be used inside FamilyProvider');
  return ctx;
}
