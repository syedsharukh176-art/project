import { useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  LogOut,
  User,
  Crown,
  Target,
  Activity,
  Footprints,
  Mail,
  Phone,
  Calendar,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { supabase } from '@/lib/supabase';
import { Spinner } from '@/components/ui/Spinner';
import { initials, formatDate } from '@/lib/utils';
import type { Subscription } from '@/lib/types';

interface ProfileScreenProps {
  onBack: () => void;
  onOpenPremium: () => void;
}

const goalLabels: Record<string, string> = {
  lose_weight: 'Lose Weight',
  lose_fat: 'Lose Fat',
  maintain_weight: 'Maintain Weight',
  build_muscle: 'Build Muscle',
  body_recomposition: 'Body Recomposition',
  improve_fitness: 'Improve Fitness',
};

const activityLabels: Record<string, string> = {
  sedentary: 'Sedentary',
  light: 'Light',
  moderate: 'Moderate',
  active: 'Active',
  very_active: 'Very Active',
};

export function ProfileScreen({ onBack, onOpenPremium }: ProfileScreenProps) {
  const { profile, user, signOut } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  const fetchSubscription = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      setSubscription(data);
    } catch {
      // Non-critical, don't show error
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSubscription();
  }, [fetchSubscription]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      showToast('success', 'Signed out successfully');
    } catch {
      showToast('error', 'Failed to sign out');
    } finally {
      setSigningOut(false);
    }
  };

  const isPro = subscription?.plan === 'pro' && subscription?.status === 'active';

  return (
    <div className="min-h-screen bg-surface-950 overflow-y-auto bg-[radial-gradient(circle_at_80%_0%,rgba(16,185,129,0.1),transparent_24rem)]">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-6 pb-4">
        <button
          onClick={onBack}
          className="w-10 h-10 rounded-full bg-surface-800 flex items-center justify-center text-surface-100 hover:bg-surface-700 transition-colors"
        >
          <ChevronLeft size={22} />
        </button>
        <h1 className="text-3xl font-bold tracking-tight text-white">Profile</h1>
      </div>

      {/* Profile card */}
      <div className="px-5 pb-6">
        <div className="card flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-brand-500 flex items-center justify-center text-white font-bold text-xl">
            {initials(profile?.full_name)}
          </div>
          <div className="flex-1">
            <p className="text-white font-bold text-lg">
              {profile?.full_name ?? 'Athlete'}
            </p>
            {isPro ? (
              <span className="inline-flex items-center gap-1 text-brand-400 text-xs font-medium mt-1">
                <Crown size={12} />
                FlexUp Pro
              </span>
            ) : (
              <span className="text-surface-200 text-xs">Free Plan</span>
            )}
          </div>
        </div>
      </div>

      {/* Account info */}
      <div className="px-5 pb-6">
        <h2 className="text-surface-100 text-sm font-semibold mb-3 uppercase tracking-wide">
          Account
        </h2>
        <div className="card space-y-3">
          {user?.email && (
            <InfoRow icon={<Mail size={18} />} label="Email" value={user.email} />
          )}
          {profile?.phone && (
            <InfoRow icon={<Phone size={18} />} label="Phone" value={profile.phone} />
          )}
          {user?.created_at && (
            <InfoRow
              icon={<Calendar size={18} />}
              label="Joined"
              value={formatDate(user.created_at)}
            />
          )}
        </div>
      </div>

      {/* Fitness info */}
      <div className="px-5 pb-6">
        <h2 className="text-surface-100 text-sm font-semibold mb-3 uppercase tracking-wide">
          Fitness Profile
        </h2>
        <div className="card space-y-3">
          {profile?.age && (
            <InfoRow icon={<User size={18} />} label="Age" value={`${profile.age} years`} />
          )}
          {profile?.gender && (
            <InfoRow
              icon={<User size={18} />}
              label="Gender"
              value={profile.gender.charAt(0).toUpperCase() + profile.gender.slice(1)}
            />
          )}
          {profile?.height_cm && (
            <InfoRow icon={<User size={18} />} label="Height" value={`${profile.height_cm} cm`} />
          )}
          {profile?.weight_kg && (
            <InfoRow icon={<User size={18} />} label="Weight" value={`${profile.weight_kg} kg`} />
          )}
          {profile?.fitness_goal && (
            <InfoRow
              icon={<Target size={18} />}
              label="Goal"
              value={goalLabels[profile.fitness_goal] ?? profile.fitness_goal}
            />
          )}
          {profile?.activity_level && (
            <InfoRow
              icon={<Activity size={18} />}
              label="Activity"
              value={activityLabels[profile.activity_level] ?? profile.activity_level}
            />
          )}
          {profile?.daily_step_goal && (
            <InfoRow
              icon={<Footprints size={18} />}
              label="Step Goal"
              value={`${profile.daily_step_goal.toLocaleString()} steps`}
            />
          )}
          {profile?.calorie_target && (
            <InfoRow
              icon={<Target size={18} />}
              label="Calorie Target"
              value={`${profile.calorie_target} kcal`}
            />
          )}
        </div>
      </div>

      {/* Premium */}
      <div className="px-5 pb-6">
        <button
          onClick={onOpenPremium}
          className="card w-full flex items-center gap-3 text-left active:scale-[0.98] transition-transform"
        >
          <div className="w-10 h-10 rounded-xl bg-brand-500/20 flex items-center justify-center">
            <Crown size={20} className="text-brand-400" />
          </div>
          <div className="flex-1">
            <p className="text-white font-medium text-sm">
              {isPro ? 'Manage Subscription' : 'Upgrade to Pro'}
            </p>
            <p className="text-surface-200 text-xs">
              {isPro ? 'You are a Pro member' : 'Unlock premium features'}
            </p>
          </div>
        </button>
      </div>

      {/* Sign out */}
      <div className="px-5 pb-10">
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl border border-error/30 text-error font-semibold hover:bg-error/10 transition-colors disabled:opacity-50"
        >
          {signingOut ? <Spinner size={18} /> : <LogOut size={18} />}
          Sign Out
        </button>
      </div>
    </div>
  );
}

interface InfoRowProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

function InfoRow({ icon, label, value }: InfoRowProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-9 h-9 rounded-xl bg-surface-800 flex items-center justify-center text-surface-200 shrink-0">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-surface-200 text-xs">{label}</p>
        <p className="text-white text-sm font-medium truncate">{value}</p>
      </div>
    </div>
  );
}
