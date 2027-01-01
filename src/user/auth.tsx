import type { User } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { syncIntelligence } from '../intelligence/sync';
import { supabase } from '../lib/supabase';
import { syncSaved } from '../library/saved';
import { registerPushDevice, unregisterPushDevice } from '../notifications/service';
import { syncAccount } from './account';

type Auth = { ready: boolean; user: User | null; signOut: () => Promise<void> };
const AuthContext = createContext<Auth | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser((current) => (current?.id === session?.user.id ? current : session?.user ?? null));
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    void (async () => {
      await Promise.allSettled([syncAccount(userId), syncSaved(userId)]);
      await Promise.allSettled([syncIntelligence(), registerPushDevice(false)]);
    })();
  }, [userId]);

  const value = useMemo<Auth>(() => ({
    ready,
    user,
    signOut: async () => {
      await unregisterPushDevice().catch(() => undefined);
      await supabase.auth.signOut({ scope: 'local' });
    },
  }), [ready, user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
