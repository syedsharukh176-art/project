import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import type { Subscription } from '@/lib/types';

interface SubscriptionState {
  subscription: Subscription | null;
  isPro: boolean;
  loading: boolean;
  error: string | null;
  fetchSubscription: () => Promise<void>;
  refresh: () => Promise<void>;
  clear: () => void;
}

export const useSubscriptionStore = create<SubscriptionState>((set) => ({
  subscription: null,
  isPro: false,
  loading: false,
  error: null,

  fetchSubscription: async () => {
    set({ loading: true, error: null });
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) {
        set({ subscription: null, isPro: false, loading: false });
        return;
      }

      const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (error) throw error;

      const sub = data as Subscription | null;
      const isPro = computeProAccess(sub);
      set({ subscription: sub, isPro, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load subscription',
      });
    }
  },

  refresh: async () => {
    await useSubscriptionStore.getState().fetchSubscription();
  },

  clear: () => set({ subscription: null, isPro: false, loading: false, error: null }),
}));

function computeProAccess(sub: Subscription | null): boolean {
  if (!sub || sub.plan !== 'pro') return false;
  if (sub.status === 'expired' || sub.status === 'past_due') return false;
  if (sub.status === 'active' || sub.status === 'canceled') {
    if (sub.current_period_end) {
      return new Date(sub.current_period_end) > new Date();
    }
    return true;
  }
  return false;
}
