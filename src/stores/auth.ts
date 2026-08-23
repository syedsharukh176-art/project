import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { useSubscriptionStore } from '@/stores/subscription';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  profileLoading: boolean;
  error: string | null;
  init: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  loading: true,
  profileLoading: false,
  error: null,

  init: async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      set({ session, user: session?.user ?? null, loading: false });

      if (session?.user) {
        await get().refreshProfile();
        await useSubscriptionStore.getState().fetchSubscription();
      }

      supabase.auth.onAuthStateChange((_event, session) => {
        set({ session, user: session?.user ?? null });
        if (session?.user) {
          (async () => {
            await get().refreshProfile();
            await useSubscriptionStore.getState().fetchSubscription();
          })();
        } else {
          set({ profile: null });
          useSubscriptionStore.getState().clear();
        }
      });
    } catch {
      set({ loading: false, error: 'Failed to initialize session' });
    }
  },

  refreshProfile: async () => {
    const user = get().user;
    if (!user) return;
    set({ profileLoading: true, error: null });
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();
      if (error) throw error;
      set({ profile: data, profileLoading: false });
    } catch {
      set({ profileLoading: false, error: 'Failed to load profile' });
    }
  },

  signOut: async () => {
    await supabase.auth.signOut();
    useSubscriptionStore.getState().clear();
    set({ profile: null, session: null, user: null });
  },

  clearError: () => set({ error: null }),
}));
