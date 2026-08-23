import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  TrendingDown,
  Footprints,
  Dumbbell,
  Plus,
  Calendar,
  Trash2,
  Flame,
  BarChart3,
  Egg,
  Wheat,
  Droplet,
  Lock,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import { useSubscriptionStore } from '@/stores/subscription';
import { useToastStore } from '@/stores/toast';
import { useStreak, useWorkoutVolume } from '@/lib/hooks';
import { InlineSpinner, Spinner } from '@/components/ui/Spinner';
import { ErrorState, EmptyState } from '@/components/ui/States';
import { Modal } from '@/components/ui/Modal';
import { ProgressRing, ProgressBar } from '@/components/ui/Progress';
import { relativeDate, todayISO, startOfDay, endOfDay } from '@/lib/utils';
import type {
  WeightEntry,
  StepRecord,
  WorkoutSession,
  Meal,
} from '@/lib/types';

interface ProgressScreenProps {
  onUpgrade: () => void;
}

export function ProgressScreen({ onUpgrade }: ProgressScreenProps) {
  const { user, profile } = useAuthStore();
  const { isPro } = useSubscriptionStore();
  const showToast = useToastStore((s) => s.showToast);
  const { streak } = useStreak();
  const { totalVolume, totalSets, totalWorkouts } = useWorkoutVolume();
  const [weightEntries, setWeightEntries] = useState<WeightEntry[]>([]);
  const [stepRecords, setStepRecords] = useState<StepRecord[]>([]);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>([]);
  const [weekMeals, setWeekMeals] = useState<Meal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showWeightModal, setShowWeightModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [stepInput, setStepInput] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const weekStart = startOfDay(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000)).toISOString();
      const dayEnd = endOfDay().toISOString();

      const [weightRes, stepsRes, workoutsRes, mealsRes] = await Promise.all([
        supabase
          .from('weight_entries')
          .select('*')
          .eq('user_id', user.id)
          .order('recorded_at', { ascending: false })
          .limit(30),
        supabase
          .from('step_records')
          .select('*')
          .eq('user_id', user.id)
          .order('recorded_at', { ascending: false })
          .limit(30),
        supabase
          .from('workout_sessions')
          .select('*')
          .eq('user_id', user.id)
          .order('started_at', { ascending: false })
          .limit(20),
        supabase
          .from('meals')
          .select('*')
          .eq('user_id', user.id)
          .gte('logged_at', weekStart)
          .lte('logged_at', dayEnd)
          .order('logged_at', { ascending: true }),
      ]);

      if (weightRes.error) throw weightRes.error;
      if (stepsRes.error) throw stepsRes.error;
      if (workoutsRes.error) throw workoutsRes.error;
      if (mealsRes.error) throw mealsRes.error;

      setWeightEntries(weightRes.data ?? []);
      setStepRecords(stepsRes.data ?? []);
      setWorkoutSessions(workoutsRes.data ?? []);
      setWeekMeals(mealsRes.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load progress');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleAddWeight = async () => {
    if (!weightInput) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('weight_entries').insert({
        weight_kg: parseFloat(weightInput),
      });
      if (error) throw error;
      showToast('success', 'Weight logged!');
      setShowWeightModal(false);
      setWeightInput('');
      fetchAll();
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to log weight'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddSteps = async () => {
    if (!stepInput) return;
    setSaving(true);
    try {
      const today = todayISO();
      const existing = stepRecords.find(
        (r) => r.recorded_at === today
      );
      if (existing) {
        const { error } = await supabase
          .from('step_records')
          .update({ steps: existing.steps + parseInt(stepInput) })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('step_records').insert({
          steps: parseInt(stepInput),
          source: 'manual',
        });
        if (error) throw error;
      }
      showToast('success', 'Steps logged!');
      setShowStepModal(false);
      setStepInput('');
      fetchAll();
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to log steps'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWeight = async (id: string) => {
    try {
      const { error } = await supabase
        .from('weight_entries')
        .delete()
        .eq('id', id);
      if (error) throw error;
      setWeightEntries(weightEntries.filter((w) => w.id !== id));
      showToast('success', 'Entry deleted');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to delete entry'
      );
    }
  };

  const stepGoal = profile?.daily_step_goal ?? 10000;
  const todaySteps = stepRecords.find((r) => r.recorded_at === todayISO());
  const latestWeight = weightEntries[0];
  const firstWeight = weightEntries[weightEntries.length - 1];
  const weightChange =
    latestWeight && firstWeight && weightEntries.length > 1
      ? latestWeight.weight_kg - firstWeight.weight_kg
      : null;

  const weeklyTrends = useMemo(() => {
    const days: { label: string; date: string; calories: number; steps: number; workouts: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayMeals = weekMeals.filter((m) => m.logged_at.startsWith(dateStr));
      const daySteps = stepRecords.find((r) => r.recorded_at === dateStr);
      const dayWorkouts = workoutSessions.filter((s) => s.started_at.startsWith(dateStr));
      days.push({
        label: d.toLocaleDateString('en-US', { weekday: 'short' }).charAt(0),
        date: dateStr,
        calories: dayMeals.reduce((sum, m) => sum + (m.calories ?? 0), 0),
        steps: daySteps?.steps ?? 0,
        workouts: dayWorkouts.length,
      });
    }
    return days;
  }, [weekMeals, stepRecords, workoutSessions]);

  const weekTotals = useMemo(() => {
    const calories = weeklyTrends.reduce((sum, d) => sum + d.calories, 0);
    const steps = weeklyTrends.reduce((sum, d) => sum + d.steps, 0);
    const workouts = weeklyTrends.reduce((sum, d) => sum + d.workouts, 0);
    const avgCalories = Math.round(calories / 7);
    const avgSteps = Math.round(steps / 7);
    return { calories, steps, workouts, avgCalories, avgSteps };
  }, [weeklyTrends]);

  const todayNutrition = useMemo(() => {
    const today = todayISO();
    const todayMeals = weekMeals.filter((m) => m.logged_at.startsWith(today));
    return {
      calories: todayMeals.reduce((sum, m) => sum + (m.calories ?? 0), 0),
      protein: todayMeals.reduce((sum, m) => sum + (m.protein_g ?? 0), 0),
      carbs: todayMeals.reduce((sum, m) => sum + (m.carbs_g ?? 0), 0),
      fat: todayMeals.reduce((sum, m) => sum + (m.fat_g ?? 0), 0),
      mealCount: todayMeals.length,
    };
  }, [weekMeals]);

  const maxDayCalories = Math.max(...weeklyTrends.map((d) => d.calories), 1);
  const maxDaySteps = Math.max(...weeklyTrends.map((d) => d.steps), 1);

  if (loading) return <InlineSpinner label="Loading progress..." />;
  if (error) return <ErrorState message={error} onRetry={fetchAll} />;

  return (
    <div className="mx-auto max-w-2xl px-5 pt-7 pb-5 space-y-6 animate-fade-in">
      <div>
        <p className="text-brand-300 text-xs font-semibold uppercase tracking-[0.18em]">Keep showing up</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">Progress</h1>
      </div>

      {/* Streak + Workout stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card-elevated p-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-accent-amber/20 flex items-center justify-center">
              <Flame size={18} className="text-accent-amber" />
            </div>
            <span className="text-surface-200 text-xs">Streak</span>
          </div>
          <p className="text-white font-bold text-2xl">{streak}</p>
          <p className="text-surface-200 text-xs">day{streak !== 1 ? 's' : ''}</p>
        </div>
        <div className="card-elevated p-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-brand-500/20 flex items-center justify-center">
              <Dumbbell size={18} className="text-brand-400" />
            </div>
            <span className="text-surface-200 text-xs">Workouts</span>
          </div>
          <p className="text-white font-bold text-2xl">{totalWorkouts}</p>
          <p className="text-surface-200 text-xs">completed</p>
        </div>
      </div>

      {/* Workout volume */}
      <div className="card relative">
        <div className="flex items-center gap-2 mb-3">
          <BarChart3 size={20} className="text-brand-400" />
          <h2 className="text-white font-medium">Workout Stats</h2>
          {!isPro && <Lock size={14} className="text-surface-200" />}
        </div>
        {!isPro ? (
          <div className="text-center py-4">
            <p className="text-surface-200 text-sm mb-3">Unlock advanced workout analytics with Pro.</p>
            <button
              onClick={onUpgrade}
              className="inline-flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold rounded-2xl px-5 py-2.5 transition-colors"
            >
              <Lock size={16} />
              Unlock with Pro
            </button>
          </div>
        ) : totalWorkouts === 0 ? (
          <p className="text-surface-200 text-sm text-center py-4">
            Complete your first workout to see your progress.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-surface-200 text-xs">Total Volume</p>
              <p className="text-white font-bold text-lg">
                {totalVolume.toLocaleString()} kg
              </p>
            </div>
            <div>
              <p className="text-surface-200 text-xs">Total Sets</p>
              <p className="text-white font-bold text-lg">{totalSets}</p>
            </div>
          </div>
        )}
      </div>

      {/* Weekly trends */}
      <div className="card relative">
        <div className="flex items-center gap-2 mb-3">
          <Calendar size={20} className="text-brand-400" />
          <h2 className="text-white font-medium">This Week</h2>
          {!isPro && <Lock size={14} className="text-surface-200" />}
        </div>
        {!isPro ? (
          <div className="text-center py-4">
            <p className="text-surface-200 text-sm mb-3">Unlock weekly trend charts and forecasts with Pro.</p>
            <button
              onClick={onUpgrade}
              className="inline-flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold rounded-2xl px-5 py-2.5 transition-colors"
            >
              <Lock size={16} />
              Unlock with Pro
            </button>
          </div>
        ) : weekTotals.calories === 0 && weekTotals.steps === 0 && weekTotals.workouts === 0 ? (
          <p className="text-surface-200 text-sm text-center py-4">
            Log meals, steps, or workouts to see your weekly trends.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <p className="text-surface-200 text-xs">Avg Calories</p>
                <p className="text-white font-bold text-sm">
                  {weekTotals.avgCalories.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-surface-200 text-xs">Avg Steps</p>
                <p className="text-white font-bold text-sm">
                  {weekTotals.avgSteps.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-surface-200 text-xs">Workouts</p>
                <p className="text-white font-bold text-sm">{weekTotals.workouts}</p>
              </div>
            </div>

            {/* Calorie bars */}
            <div>
              <p className="text-surface-200 text-xs mb-2">Calories per day</p>
              <div className="flex items-end justify-between gap-1.5 h-20">
                {weeklyTrends.map((d) => (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full bg-surface-800 rounded-md overflow-hidden flex items-end" style={{ height: '56px' }}>
                      <div
                        className="w-full bg-brand-500 rounded-md transition-all duration-500"
                        style={{ height: `${(d.calories / maxDayCalories) * 100}%` }}
                      />
                    </div>
                    <span className="text-surface-200 text-[10px]">{d.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Step bars */}
            <div>
              <p className="text-surface-200 text-xs mb-2">Steps per day</p>
              <div className="flex items-end justify-between gap-1.5 h-20">
                {weeklyTrends.map((d) => (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full bg-surface-800 rounded-md overflow-hidden flex items-end" style={{ height: '56px' }}>
                      <div
                        className="w-full bg-accent-blue rounded-md transition-all duration-500"
                        style={{ height: `${(d.steps / maxDaySteps) * 100}%` }}
                      />
                    </div>
                    <span className="text-surface-200 text-[10px]">{d.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Today's nutrition */}
      <div className="card">
        <div className="flex items-center gap-2 mb-3">
          <Flame size={20} className="text-brand-400" />
          <h2 className="text-white font-medium">Today's Nutrition</h2>
        </div>
        {todayNutrition.mealCount === 0 ? (
          <p className="text-surface-200 text-sm text-center py-4">
            No meals logged today. Add meals from the Nutrition tab.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-surface-200 text-sm">Calories</span>
              <span className="text-white font-bold">
                {todayNutrition.calories.toLocaleString()} kcal
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="flex items-center gap-2">
                <Egg size={16} className="text-brand-400" />
                <div>
                  <p className="text-surface-200 text-[10px]">Protein</p>
                  <p className="text-white font-bold text-sm">
                    {Math.round(todayNutrition.protein)}g
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Wheat size={16} className="text-accent-amber" />
                <div>
                  <p className="text-surface-200 text-[10px]">Carbs</p>
                  <p className="text-white font-bold text-sm">
                    {Math.round(todayNutrition.carbs)}g
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Droplet size={16} className="text-accent-blue" />
                <div>
                  <p className="text-surface-200 text-[10px]">Fat</p>
                  <p className="text-white font-bold text-sm">
                    {Math.round(todayNutrition.fat)}g
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Steps today */}
      <div className="card relative overflow-hidden">
        <div className="absolute -top-8 -right-8 w-32 h-32 bg-brand-500/10 rounded-full blur-2xl" />
        <div className="relative flex items-center gap-5">
          <ProgressRing
            value={todaySteps?.steps ?? 0}
            max={stepGoal}
            size={100}
            strokeWidth={9}
          >
            <div className="text-center">
              <p className="text-xl font-bold text-white">
                {todaySteps?.steps?.toLocaleString() ?? '0'}
              </p>
              <p className="text-surface-200 text-[10px]">steps</p>
            </div>
          </ProgressRing>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <Footprints size={18} className="text-brand-400" />
              <span className="text-white font-medium">Today's Steps</span>
            </div>
            <p className="text-surface-200 text-sm">
              Goal: {stepGoal.toLocaleString()}
            </p>
            <button
              onClick={() => setShowStepModal(true)}
              className="mt-2 flex items-center gap-1.5 bg-brand-500/10 border border-brand-500/30 text-brand-400 text-sm font-semibold rounded-2xl px-4 py-2 transition-colors hover:bg-brand-500/20"
            >
              <Plus size={16} />
              Log Steps
            </button>
          </div>
        </div>
      </div>

      {/* Weight history */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <TrendingDown size={20} className="text-brand-400" />
            <h2 className="text-white font-medium">Weight History</h2>
          </div>
          <button
            onClick={() => setShowWeightModal(true)}
            className="flex items-center gap-1.5 bg-surface-800 text-surface-100 text-sm font-medium rounded-2xl px-3 py-2 hover:bg-surface-700 transition-colors"
          >
            <Plus size={16} />
            Add
          </button>
        </div>
        {weightEntries.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<TrendingDown size={28} />}
              title="No weight entries"
              description="Log your weight to track progress over time"
            />
          </div>
        ) : (
          <div className="space-y-2">
            {weightChange !== null && (
              <div className="card-elevated flex items-center justify-between">
                <span className="text-surface-200 text-sm">Total change</span>
                <span
                  className={`font-bold ${
                    weightChange < 0
                      ? 'text-brand-400'
                      : weightChange > 0
                        ? 'text-accent-amber'
                        : 'text-surface-100'
                  }`}
                >
                  {weightChange > 0 ? '+' : ''}
                  {weightChange.toFixed(1)} kg
                </span>
              </div>
            )}
            {weightEntries.slice(0, 10).map((entry) => (
              <div
                key={entry.id}
                className="card-elevated flex items-center justify-between py-3.5"
              >
                <div>
                  <p className="text-white font-medium">
                    {entry.weight_kg} kg
                  </p>
                  <p className="text-surface-200 text-xs">
                    {relativeDate(entry.recorded_at)}
                  </p>
                </div>
                <button
                  onClick={() => handleDeleteWeight(entry.id)}
                  className="text-surface-200 hover:text-error transition-colors p-1"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Step history */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Footprints size={20} className="text-brand-400" />
          <h2 className="text-white font-medium">Step History</h2>
        </div>
        {stepRecords.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Footprints size={28} />}
              title="No step records"
              description="Log your steps manually to track daily activity"
            />
          </div>
        ) : (
          <div className="space-y-2">
            {stepRecords.slice(0, 10).map((record) => (
              <div
                key={record.id}
                className="card-elevated flex items-center justify-between py-3.5"
              >
                <div>
                  <p className="text-white font-medium">
                    {record.steps.toLocaleString()} steps
                  </p>
                  <p className="text-surface-200 text-xs">
                    {relativeDate(record.recorded_at)}
                  </p>
                </div>
                <div className="w-24">
                  <ProgressBar
                    value={record.steps}
                    max={stepGoal}
                    color="#10b981"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Workout history */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Dumbbell size={20} className="text-brand-400" />
          <h2 className="text-white font-medium">Workout History</h2>
        </div>
        {workoutSessions.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Dumbbell size={28} />}
              title="No workouts yet"
              description="Start a workout from the Workouts tab"
            />
          </div>
        ) : (
          <div className="space-y-2">
            {workoutSessions.slice(0, 10).map((session) => (
              <div
                key={session.id}
                className="card-elevated flex items-center justify-between py-3.5"
              >
                <div>
                  <p className="text-white font-medium">{session.name}</p>
                  <p className="text-surface-200 text-xs">
                    {relativeDate(session.started_at)}
                    {session.duration_sec &&
                      ` · ${Math.floor(session.duration_sec / 60)}m`}
                  </p>
                </div>
                <div
                  className={`w-3 h-3 rounded-full ${
                    session.ended_at ? 'bg-brand-500' : 'bg-accent-amber'
                  }`}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Weight modal */}
      <Modal
        open={showWeightModal}
        onClose={() => setShowWeightModal(false)}
        title="Log Weight"
      >
        <div className="space-y-4">
          <div>
            <label className="text-surface-100 text-sm font-medium mb-2 block">
              Weight (kg)
            </label>
            <input
              type="number"
              inputMode="decimal"
              placeholder="e.g. 70.5"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="input-field text-center text-xl font-bold"
              autoFocus
              step={0.1}
            />
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowWeightModal(false)}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              onClick={handleAddWeight}
              disabled={!weightInput || saving}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              {saving ? (
                <>
                  <Spinner size={18} className="text-white" />
                  Saving...
                </>
              ) : (
                'Save'
              )}
            </button>
          </div>
        </div>
      </Modal>

      {/* Step modal */}
      <Modal
        open={showStepModal}
        onClose={() => setShowStepModal(false)}
        title="Log Steps"
      >
        <div className="space-y-4">
          <div>
            <label className="text-surface-100 text-sm font-medium mb-2 block">
              Steps to Add
            </label>
            <input
              type="number"
              inputMode="numeric"
              placeholder="e.g. 5000"
              value={stepInput}
              onChange={(e) => setStepInput(e.target.value)}
              className="input-field text-center text-xl font-bold"
              autoFocus
            />
            {todaySteps && (
              <p className="text-surface-200 text-xs mt-2">
                Today's total: {todaySteps.steps.toLocaleString()} steps
              </p>
            )}
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowStepModal(false)}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              onClick={handleAddSteps}
              disabled={!stepInput || saving}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              {saving ? (
                <>
                  <Spinner size={18} className="text-white" />
                  Saving...
                </>
              ) : (
                'Add Steps'
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
