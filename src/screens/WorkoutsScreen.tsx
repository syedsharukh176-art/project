import { useState, useEffect, useCallback } from 'react';
import {
  Dumbbell,
  Plus,
  Play,
  Clock,
  Calendar,
  Trash2,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import { useSubscriptionStore } from '@/stores/subscription';
import { useToastStore } from '@/stores/toast';
import { InlineSpinner, Spinner } from '@/components/ui/Spinner';
import { ErrorState, EmptyState } from '@/components/ui/States';
import { Modal } from '@/components/ui/Modal';
import { ProGate } from '@/components/ui/ProGate';
import { WorkoutSuggestionModal } from '@/components/workout/WorkoutSuggestionModal';
import {
  FREE_FEATURE_LIMIT,
  canUseFreeFeature,
  getFreeFeatureUsageCount,
  hasReachedFreeFeatureLimit,
} from '@/lib/usage';
import { relativeDate, formatTime } from '@/lib/utils';
import type { WorkoutSession, WorkoutSessionInsert, Exercise } from '@/lib/types';
import type { SuggestedExercise } from '@/lib/gemini';

interface WorkoutsScreenProps {
  onUpgrade: () => void;
}

export function WorkoutsScreen({ onUpgrade }: WorkoutsScreenProps) {
  const { user } = useAuthStore();
  const { isPro } = useSubscriptionStore();
  const showToast = useToastStore((s) => s.showToast);
  const workoutLocked = !isPro && hasReachedFreeFeatureLimit('workout', user?.id, false);
  const workoutUsageCount = user ? getFreeFeatureUsageCount('workout', user.id) : 0;
  const workoutsLeft = isPro ? 'Unlimited' : Math.max(0, FREE_FEATURE_LIMIT - workoutUsageCount);
  const workoutCounterLabel = isPro ? 'Unlimited' : `Free: ${workoutsLeft} workout${workoutsLeft === 1 ? '' : 's'} left`;
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showStartModal, setShowStartModal] = useState(false);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showAIUpgrade, setShowAIUpgrade] = useState(false);
  const [workoutName, setWorkoutName] = useState('');
  const [starting, setStarting] = useState(false);
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [exercisesBySession, setExercisesBySession] = useState<Record<string, Exercise[]>>({});
  const [exercisesLoading, setExercisesLoading] = useState<Set<string>>(new Set());

  const fetchSessions = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('started_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      setSessions(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workouts');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const fetchExercises = useCallback(async (sessionId: string) => {
    setExercisesLoading((prev) => new Set(prev).add(sessionId));
    try {
      const { data, error } = await supabase
        .from('exercises')
        .select('*')
        .eq('workout_session_id', sessionId)
        .order('order_index', { ascending: true });
      if (error) throw error;
      setExercisesBySession((prev) => ({ ...prev, [sessionId]: data ?? [] }));
    } catch {
      // non-critical
    } finally {
      setExercisesLoading((prev) => {
        const next = new Set(prev);
        next.delete(sessionId);
        return next;
      });
    }
  }, []);

  const todaySessions = sessions.filter((s) => {
    const today = new Date().toDateString();
    return new Date(s.started_at).toDateString() === today;
  });

  const historySessions = sessions.filter((s) => {
    const today = new Date().toDateString();
    return new Date(s.started_at).toDateString() !== today;
  });

  const handleStartWorkout = async () => {
    if (!user || !workoutName.trim()) return;
    setStarting(true);
    try {
      const insert: WorkoutSessionInsert = {
        name: workoutName.trim(),
        started_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from('workout_sessions')
        .insert(insert)
        .select()
        .single();
      if (error) throw error;
      setSessions([data, ...sessions]);
      showToast('success', 'Workout started!');
      setShowStartModal(false);
      setWorkoutName('');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to start workout'
      );
    } finally {
      setStarting(false);
    }
  };

  const handleStartAIWorkout = async (name: string, suggestedExercises: SuggestedExercise[]) => {
    if (!user) return;
    const insert: WorkoutSessionInsert = {
      name,
      started_at: new Date().toISOString(),
    };
    const { data: session, error: sessionErr } = await supabase
      .from('workout_sessions')
      .insert(insert)
      .select()
      .single();
    if (sessionErr) throw sessionErr;

    if (suggestedExercises.length > 0) {
      const exerciseInserts = suggestedExercises.map((ex, i) => ({
        workout_session_id: session.id,
        name: ex.name,
        sets: ex.sets ?? null,
        reps: ex.reps ? parseInt(ex.reps) || null : null,
        rest_sec: ex.rest_seconds ?? null,
        order_index: i,
      }));
      const { error: exErr } = await supabase.from('exercises').insert(exerciseInserts);
      if (exErr) throw exErr;
    }

    setSessions([session, ...sessions]);
    setExercisesBySession((prev) => ({
      ...prev,
      [session.id]: suggestedExercises.map((ex, i) => ({
        id: `temp-${session.id}-${i}`,
        workout_session_id: session.id,
        name: ex.name,
        sets: ex.sets ?? null,
        reps: ex.reps ? parseInt(ex.reps) || null : null,
        weight_kg: null,
        duration_sec: null,
        rest_sec: ex.rest_seconds ?? null,
        order_index: i,
      })) as Exercise[],
    }));
  };

  const handleEndWorkout = async (sessionId: string) => {
    try {
      const session = sessions.find((s) => s.id === sessionId);
      if (!session) return;
      const startedAt = new Date(session.started_at);
      const now = new Date();
      const durationSec = Math.round(
        (now.getTime() - startedAt.getTime()) / 1000
      );
      const { error } = await supabase
        .from('workout_sessions')
        .update({ ended_at: now.toISOString(), duration_sec: durationSec })
        .eq('id', sessionId);
      if (error) throw error;
      setSessions(
        sessions.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                ended_at: now.toISOString(),
                duration_sec: durationSec,
              }
            : s
        )
      );
      showToast('success', 'Workout completed!');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to end workout'
      );
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      const { error } = await supabase
        .from('workout_sessions')
        .delete()
        .eq('id', sessionId);
      if (error) throw error;
      setSessions(sessions.filter((s) => s.id !== sessionId));
      showToast('success', 'Workout deleted');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to delete workout'
      );
    }
  };

  const toggleExpand = (sessionId: string) => {
    if (expandedSession === sessionId) {
      setExpandedSession(null);
    } else {
      setExpandedSession(sessionId);
      if (!exercisesBySession[sessionId]) {
        fetchExercises(sessionId);
      }
    }
  };

  if (loading) return <InlineSpinner label="Loading workouts..." />;
  if (error) return <ErrorState message={error} onRetry={fetchSessions} />;

  return (
    <div className="mx-auto max-w-2xl px-5 pt-7 pb-5 space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-white">Workouts</h1>
          <span className="text-xs font-medium text-brand-400 bg-surface-800 rounded-full px-2.5 py-1.5">
            {workoutCounterLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (isPro || canUseFreeFeature('workout', user?.id, false)) {
                setShowAIModal(true);
              } else {
                setShowAIUpgrade(true);
              }
            }}
            className="flex items-center gap-1.5 bg-surface-800 hover:bg-surface-700 text-brand-400 text-sm font-semibold rounded-2xl px-4 py-2.5 transition-colors"
          >
            <Sparkles size={18} />
            AI
          </button>
          <button
            onClick={() => setShowStartModal(true)}
            className="flex items-center gap-1.5 bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold rounded-2xl px-4 py-2.5 transition-colors"
          >
            <Plus size={18} />
            Start
          </button>
        </div>
      </div>

      {/* Today's workout */}
      <div>
        <h2 className="text-surface-100 text-sm font-semibold mb-3 uppercase tracking-wide">
          Today
        </h2>
        {todaySessions.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Dumbbell size={28} />}
              title="No workout today"
              description="Start a workout to track your progress"
              action={
                <button
                  onClick={() => setShowStartModal(true)}
                  className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold rounded-2xl px-5 py-2.5 transition-colors"
                >
                  <Play size={16} />
                  Start Workout
                </button>
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {todaySessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                exercises={exercisesBySession[session.id] ?? []}
                exercisesLoading={exercisesLoading.has(session.id)}
                expanded={expandedSession === session.id}
                onToggle={() => toggleExpand(session.id)}
                onEnd={() => handleEndWorkout(session.id)}
                onDelete={() => handleDeleteSession(session.id)}
                onExercisesChanged={() => fetchExercises(session.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* History */}
      {historySessions.length > 0 && (
        <div>
          <h2 className="text-surface-100 text-sm font-semibold mb-3 uppercase tracking-wide">
            History
          </h2>
          <div className="space-y-3">
            {historySessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                exercises={exercisesBySession[session.id] ?? []}
                exercisesLoading={exercisesLoading.has(session.id)}
                expanded={expandedSession === session.id}
                onToggle={() => toggleExpand(session.id)}
                onEnd={() => handleEndWorkout(session.id)}
                onDelete={() => handleDeleteSession(session.id)}
                onExercisesChanged={() => fetchExercises(session.id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Start workout modal */}
      <Modal
        open={showStartModal}
        onClose={() => setShowStartModal(false)}
        title="Start Workout"
      >
        <div className="space-y-4">
          <div>
            <label className="text-surface-100 text-sm font-medium mb-2 block">
              Workout Name
            </label>
            <input
              type="text"
              placeholder="e.g. Push Day, Morning Run"
              value={workoutName}
              onChange={(e) => setWorkoutName(e.target.value)}
              className="input-field"
              autoFocus
            />
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowStartModal(false)}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              onClick={handleStartWorkout}
              disabled={!workoutName.trim() || starting}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              {starting ? (
                <>
                  <Spinner size={18} className="text-white" />
                  Starting...
                </>
              ) : (
                <>
                  <Play size={18} />
                  Start
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>


      <WorkoutSuggestionModal
        open={showAIModal}
        onClose={() => setShowAIModal(false)}
        onStartWorkout={handleStartAIWorkout}
      />

      <Modal
        open={showAIUpgrade}
        onClose={() => setShowAIUpgrade(false)}
        title="AI Workout Generator"
      >
        <ProGate
          featureName="AI Workout Generator"
          description="Get personalized workout plans generated by AI based on your fitness goals."
          onUpgrade={() => {
            setShowAIUpgrade(false);
            onUpgrade();
          }}
        />
      </Modal>
    </div>
  );
}

interface SessionCardProps {
  session: WorkoutSession;
  exercises: Exercise[];
  exercisesLoading: boolean;
  expanded: boolean;
  onToggle: () => void;
  onEnd: () => void;
  onDelete: () => void;
  onExercisesChanged: () => void;
}

function SessionCard({
  session,
  exercises,
  exercisesLoading,
  expanded,
  onToggle,
  onEnd,
  onDelete,
  onExercisesChanged,
}: SessionCardProps) {
  const showToast = useToastStore((s) => s.showToast);
  const isActive = !session.ended_at;
  const duration = session.duration_sec
    ? `${Math.floor(session.duration_sec / 60)}m ${session.duration_sec % 60}s`
    : null;

  const [showExerciseModal, setShowExerciseModal] = useState(false);
  const [exName, setExName] = useState('');
  const [exSets, setExSets] = useState('');
  const [exReps, setExReps] = useState('');
  const [exWeight, setExWeight] = useState('');
  const [savingExercise, setSavingExercise] = useState(false);

  const totalVolume = exercises.reduce((sum, ex) => {
    return sum + (ex.sets ?? 0) * (ex.reps ?? 0) * (ex.weight_kg ?? 0);
  }, 0);
  const totalSets = exercises.reduce((sum, ex) => sum + (ex.sets ?? 0), 0);

  const handleAddExercise = async () => {
    if (!exName.trim()) return;
    setSavingExercise(true);
    try {
      const { error } = await supabase.from('exercises').insert({
        workout_session_id: session.id,
        name: exName.trim(),
        sets: exSets ? parseInt(exSets) : null,
        reps: exReps ? parseInt(exReps) : null,
        weight_kg: exWeight ? parseFloat(exWeight) : null,
        order_index: exercises.length,
      });
      if (error) throw error;
      showToast('success', 'Exercise added!');
      setShowExerciseModal(false);
      setExName('');
      setExSets('');
      setExReps('');
      setExWeight('');
      onExercisesChanged();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to add exercise');
    } finally {
      setSavingExercise(false);
    }
  };

  const handleDeleteExercise = async (exId: string) => {
    try {
      const { error } = await supabase.from('exercises').delete().eq('id', exId);
      if (error) throw error;
      onExercisesChanged();
    } catch {
      // non-critical
    }
  };

  return (
    <div className="card">
      <div className="flex items-start justify-between">
        <button onClick={onToggle} className="flex items-center gap-3 flex-1 text-left">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
              isActive
                ? 'bg-brand-500/20'
                : 'bg-surface-800'
            }`}
          >
            <Dumbbell
              size={20}
              className={isActive ? 'text-brand-400' : 'text-surface-200'}
            />
          </div>
          <div className="flex-1">
            <p className="text-white font-medium">{session.name}</p>
            <div className="flex items-center gap-3 text-surface-200 text-xs mt-1">
              <span className="flex items-center gap-1">
                <Calendar size={12} />
                {relativeDate(session.started_at)}
              </span>
              <span className="flex items-center gap-1">
                <Clock size={12} />
                {formatTime(session.started_at)}
              </span>
              {duration && <span>{duration}</span>}
            </div>
          </div>
        </button>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggle}
            className="text-surface-200 p-1"
          >
            {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
          <button
            onClick={onDelete}
            className="text-surface-200 hover:text-error transition-colors p-1"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 pt-4 border-t border-surface-800 space-y-3">
          {exercisesLoading ? (
            <div className="flex justify-center py-4">
              <Spinner size={20} />
            </div>
          ) : exercises.length === 0 ? (
            <p className="text-surface-200 text-sm text-center py-3">
              No exercises logged yet
            </p>
          ) : (
            <>
              {exercises.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between bg-surface-850 rounded-2xl px-4 py-3"
                >
                  <div>
                    <p className="text-white text-sm font-medium">{ex.name}</p>
                    <p className="text-surface-200 text-xs mt-0.5">
                      {ex.sets ?? 0} sets × {ex.reps ?? 0} reps
                      {ex.weight_kg ? ` @ ${ex.weight_kg}kg` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-brand-400 text-xs font-medium">
                      {((ex.sets ?? 0) * (ex.reps ?? 0) * (ex.weight_kg ?? 0)).toLocaleString()} kg vol
                    </span>
                    <button
                      onClick={() => handleDeleteExercise(ex.id)}
                      className="text-surface-200 hover:text-error transition-colors p-1"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between text-xs text-surface-200 px-1">
                <span>Total sets: {totalSets}</span>
                <span>Total volume: {Math.round(totalVolume).toLocaleString()} kg</span>
              </div>
            </>
          )}

          {isActive && (
            <button
              onClick={() => setShowExerciseModal(true)}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-surface-800 border border-surface-700 text-surface-100 text-sm font-medium hover:bg-surface-700 transition-colors"
            >
              <Plus size={16} />
              Add Exercise
            </button>
          )}

          {isActive && (
            <button
              onClick={onEnd}
              className="w-full py-2.5 rounded-2xl bg-brand-500/10 border border-brand-500/30 text-brand-400 text-sm font-semibold hover:bg-brand-500/20 transition-colors"
            >
              End Workout
            </button>
          )}
        </div>
      )}

      {/* Add exercise modal */}
      <Modal
        open={showExerciseModal}
        onClose={() => setShowExerciseModal(false)}
        title="Add Exercise"
      >
        <div className="space-y-4">
          <div>
            <label className="text-surface-100 text-sm font-medium mb-2 block">
              Exercise Name
            </label>
            <input
              type="text"
              placeholder="e.g. Bench Press"
              value={exName}
              onChange={(e) => setExName(e.target.value)}
              className="input-field"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-surface-100 text-xs font-medium mb-1.5 block">
                Sets
              </label>
              <input
                type="number"
                inputMode="numeric"
                placeholder="3"
                value={exSets}
                onChange={(e) => setExSets(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="text-surface-100 text-xs font-medium mb-1.5 block">
                Reps
              </label>
              <input
                type="number"
                inputMode="numeric"
                placeholder="10"
                value={exReps}
                onChange={(e) => setExReps(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="text-surface-100 text-xs font-medium mb-1.5 block">
                Weight (kg)
              </label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="60"
                value={exWeight}
                onChange={(e) => setExWeight(e.target.value)}
                className="input-field"
              />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setShowExerciseModal(false)}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              onClick={handleAddExercise}
              disabled={!exName.trim() || savingExercise}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              {savingExercise ? (
                <>
                  <Spinner size={18} className="text-white" />
                  Adding...
                </>
              ) : (
                <>
                  <Check size={18} />
                  Add
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
