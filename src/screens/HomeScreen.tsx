import { useMemo } from 'react';
import {
  Flame,
  Footprints,
  Dumbbell,
  TrendingDown,
  Settings,
  ChevronRight,
  Egg,
  Wheat,
  Droplet,
  Apple,
  Bot,
  ScanLine,
} from 'lucide-react';
import { useTodayData, calculateNutritionTotals } from '@/lib/hooks';
import { useAuthStore } from '@/stores/auth';
import { ProgressRing, ProgressBar } from '@/components/ui/Progress';
import { InlineSpinner } from '@/components/ui/Spinner';
import { ErrorState } from '@/components/ui/States';
import { firstName, relativeDate } from '@/lib/utils';
import type { TabKey } from '@/components/layout/BottomNav';

interface HomeScreenProps {
  onOpenSettings: () => void;
  onNavigate: (tab: TabKey) => void;
}

export function HomeScreen({ onOpenSettings, onNavigate }: HomeScreenProps) {
  const { profile } = useAuthStore();
  const { meals, steps, workoutSessions, latestWeight, loading, error, refetch } =
    useTodayData();

  const totals = useMemo(() => calculateNutritionTotals(meals), [meals]);

  const calorieTarget = profile?.calorie_target ?? 0;
  const caloriesConsumed = totals.calories;
  const caloriesRemaining = Math.max(0, calorieTarget - caloriesConsumed);

  const stepGoal = profile?.daily_step_goal ?? 10000;
  const stepsToday = steps?.steps ?? 0;

  const workoutDone = workoutSessions.length > 0;

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const motivation = useMemo(() => {
    if (workoutDone) return 'Workout complete. That is another win.';
    if (calorieTarget > 0 && caloriesConsumed >= calorieTarget) {
      return 'You reached today\'s nutrition target. Keep the momentum going.';
    }
    if (stepsToday >= stepGoal) return 'You hit your step goal. Keep showing up.';
    if (caloriesConsumed > 0 || stepsToday > 0) {
      return 'You\'re getting closer to today\'s goal.';
    }
    return 'Small steps still count. Start with one action.';
  }, [calorieTarget, caloriesConsumed, stepGoal, stepsToday, workoutDone]);

  if (loading) return <InlineSpinner label="Loading your dashboard..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  return (
    <div className="mx-auto max-w-2xl px-5 pt-7 pb-5 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-brand-300 text-xs font-semibold uppercase tracking-[0.18em]">{greeting}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">
            {firstName(profile?.full_name)}
          </h1>
        </div>
        <button
          onClick={onOpenSettings}
          aria-label="Open profile settings"
          className="w-11 h-11 rounded-xl bg-surface-850 border border-surface-700/80 flex items-center justify-center text-surface-100 hover:bg-surface-700 transition-colors"
        >
          <Settings size={22} />
        </button>
      </div>

      <section className="relative isolate flex min-h-[112px] items-center overflow-hidden rounded-2xl border border-brand-500/25 bg-gradient-to-br from-surface-900 via-surface-850 to-[#0b211d] px-5 py-4 shadow-[0_18px_40px_rgba(0,0,0,0.24)] sm:min-h-[124px] sm:px-7 sm:py-5" aria-label="Ready to build">
        <div className="absolute inset-y-0 right-0 w-3/5 bg-gradient-to-l from-brand-500/10 to-transparent" />
        <div className="absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-brand-500/10 blur-3xl" />
        <div className="relative z-10 max-w-[72%] sm:max-w-[68%]">
          <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-brand-300">Your next rep starts here</p>
          <h2 className="text-[clamp(1.55rem,6vw,2.5rem)] font-black leading-[0.92] tracking-tight text-white">
            READY TO BUILD?
          </h2>
          <div className="mt-3 h-1 w-10 rounded-full bg-brand-400 shadow-[0_0_14px_rgba(52,211,153,0.7)]" />
        </div>
      </section>

      <div className="rounded-2xl border border-brand-500/20 bg-brand-500/[0.07] px-4 py-3.5">
        <p className="text-sm font-medium leading-6 text-brand-100">{motivation}</p>
        <p className="mt-1 text-xs text-brand-300/80">Your consistency is building something bigger.</p>
      </div>

      {/* Calorie ring card */}
      <div className="card relative overflow-hidden border-brand-500/20 bg-gradient-to-br from-surface-900 to-surface-850">
        <div className="absolute -top-8 -right-8 w-32 h-32 bg-brand-500/10 rounded-full blur-2xl" />
        <div className="relative flex items-center gap-5">
          <ProgressRing
            value={caloriesConsumed}
            max={calorieTarget || 1}
            size={110}
            strokeWidth={10}
          >
            <div className="text-center">
              <p className="text-2xl font-bold text-white">
                {caloriesRemaining}
              </p>
              <p className="text-surface-200 text-[10px] uppercase tracking-wide">
                remaining
              </p>
            </div>
          </ProgressRing>
          <div className="flex-1 space-y-3">
            <div>
              <p className="text-surface-200 text-xs">Calories</p>
              <p className="text-white font-semibold text-lg">
                {caloriesConsumed}{' '}
                <span className="text-surface-200 text-sm font-normal">
                  / {calorieTarget || '—'} kcal
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-brand-400 text-sm">
              <Flame size={16} />
              <span>
                {calorieTarget > 0
                  ? `${Math.round((caloriesConsumed / calorieTarget) * 100)}% of goal`
                  : 'Set up your profile'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Macros */}
      <div className="grid grid-cols-3 gap-3">
        <MacroCard
          icon={<Egg size={18} />}
          label="Protein"
          value={Math.round(totals.protein)}
          target={profile?.protein_target_g}
          color="#10b981"
        />
        <MacroCard
          icon={<Wheat size={18} />}
          label="Carbs"
          value={Math.round(totals.carbs)}
          target={profile?.carbs_target_g}
          color="#f59e0b"
        />
        <MacroCard
          icon={<Droplet size={18} />}
          label="Fat"
          value={Math.round(totals.fat)}
          target={profile?.fat_target_g}
          color="#3b82f6"
        />
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-surface-200">Quick actions</h2>
          <span className="text-xs text-surface-200">Make today count</span>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <QuickAction icon={<Apple size={19} />} label="Nutrition" onClick={() => onNavigate('nutrition')} />
          <QuickAction icon={<ScanLine size={19} />} label="Scan meal" onClick={() => onNavigate('nutrition')} />
          <QuickAction icon={<Bot size={19} />} label="AI Coach" onClick={() => onNavigate('coach')} />
        </div>
      </div>

      {/* Steps card */}
      <button
        onClick={() => onNavigate('progress')}
        className="card w-full text-left active:scale-[0.98] transition-transform"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Footprints size={20} className="text-brand-400" />
            <span className="text-white font-medium">Steps Today</span>
          </div>
          <ChevronRight size={18} className="text-surface-200" />
        </div>
        <div className="flex items-end justify-between mb-2">
          <p className="text-3xl font-bold text-white">
            {stepsToday.toLocaleString()}
          </p>
          <p className="text-surface-200 text-sm">
            / {stepGoal.toLocaleString()}
          </p>
        </div>
        <ProgressBar
          value={stepsToday}
          max={stepGoal}
          color="#10b981"
        />
      </button>

      {/* Workout status */}
      <button
        onClick={() => onNavigate('workouts')}
        className="card w-full text-left active:scale-[0.98] transition-transform"
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Dumbbell size={20} className="text-brand-400" />
            <span className="text-white font-medium">Today's Workout</span>
          </div>
          <ChevronRight size={18} className="text-surface-200" />
        </div>
        {workoutDone ? (
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-brand-500/20 flex items-center justify-center">
              <Dumbbell size={16} className="text-brand-400" />
            </div>
            <div>
              <p className="text-white text-sm font-medium">
                {workoutSessions[0]?.name || 'Workout completed'}
              </p>
              <p className="text-surface-200 text-xs">
                {workoutSessions.length} session
                {workoutSessions.length > 1 ? 's' : ''} today
              </p>
            </div>
          </div>
        ) : (
          <p className="text-surface-200 text-sm">
            No workout logged yet. Tap to start one.
          </p>
        )}
      </button>

      {/* Weight summary */}
      <div className="card">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <TrendingDown size={20} className="text-brand-400" />
            <span className="text-white font-medium">Weight</span>
          </div>
          <button
            onClick={() => onNavigate('progress')}
            className="text-brand-400 text-sm font-medium"
          >
            View
          </button>
        </div>
        {latestWeight ? (
          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-bold text-white">
              {latestWeight.weight_kg}
            </p>
            <p className="text-surface-200 text-sm">kg</p>
            <p className="text-surface-200 text-xs ml-auto">
              {relativeDate(latestWeight.recorded_at)}
            </p>
          </div>
        ) : (
          <p className="text-surface-200 text-sm">
            No weight entries yet. Add one from Progress.
          </p>
        )}
      </div>
    </div>
  );
}

interface MacroCardProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  target: number | null | undefined;
  color: string;
}

function MacroCard({ icon, label, value, target, color }: MacroCardProps) {
  return (
    <div className="card-elevated p-4">
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center mb-2"
        style={{ backgroundColor: `${color}20` }}
      >
        <span style={{ color }}>{icon}</span>
      </div>
      <p className="text-surface-200 text-xs">{label}</p>
      <p className="text-white font-bold text-lg">
        {value}
        <span className="text-surface-200 text-xs font-normal">
          {' '}
          / {target ?? '—'}g
        </span>
      </p>
      <div className="mt-2">
        <ProgressBar value={value} max={target ?? 1} color={color} />
      </div>
    </div>
  );
}

interface QuickActionProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}

function QuickAction({ icon, label, onClick }: QuickActionProps) {
  return (
    <button
      onClick={onClick}
      className="flex min-h-[92px] flex-col items-start justify-between rounded-2xl border border-surface-700/70 bg-surface-850/90 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-brand-500/50 hover:bg-surface-800 active:scale-[0.98]"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/15 text-brand-300">
        {icon}
      </span>
      <span className="text-sm font-semibold text-white">{label}</span>
    </button>
  );
}
