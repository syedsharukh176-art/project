import { useState } from 'react';
import {
  Sparkles,
  Dumbbell,
  Clock,
  Flame,
  Target,
  ListChecks,
  Heart,
  AlertTriangle,
  Play,
  Plus,
  Minus,
} from 'lucide-react';
import { getWorkoutSuggestion } from '@/lib/gemini';
import type { WorkoutSuggestion, SuggestedExercise } from '@/lib/gemini';
import { useAuthStore } from '@/stores/auth';
import { useSubscriptionStore } from '@/stores/subscription';
import { useToastStore } from '@/stores/toast';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { canUseFreeFeature, recordSuccessfulFeatureUsage } from '@/lib/usage';

type Goal = 'Build Muscle' | 'Lose Fat' | 'Strength' | 'Endurance' | 'General Fitness';
type Experience = "Beginner" | "Intermediate" | "Advanced";
type Location = "Gym" | "Home" | "No Equipment";
type MuscleGroup = "Chest" | "Back" | "Shoulders" | "Arms" | "Legs" | "Glutes" | "Core" | "Full Body";
type Duration = 15 | 30 | 45 | 60 | 90;

interface WorkoutSuggestionModalProps {
  open: boolean;
  onClose: () => void;
  onStartWorkout: (name: string, exercises: SuggestedExercise[]) => Promise<void>;
}

const goals: Goal[] = ["Build Muscle", "Lose Fat", "Strength", "Endurance", "General Fitness"];
const experiences: Experience[] = ["Beginner", "Intermediate", "Advanced"];
const locations: Location[] = ["Gym", "Home", "No Equipment"];
const muscleGroups: MuscleGroup[] = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Glutes", "Core", "Full Body"];
const durations: Duration[] = [15, 30, 45, 60, 90];

function Chip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-2 rounded-2xl border text-xs font-medium transition-all ${
        selected
          ? "bg-brand-500/10 border-brand-500 text-brand-400"
          : "bg-surface-850 border-surface-700 text-surface-200 hover:border-surface-200"
      }`}
    >
      {label}
    </button>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="text-surface-100 text-sm font-medium mb-2 block">{children}</label>
  );
}

export function WorkoutSuggestionModal({ open, onClose, onStartWorkout }: WorkoutSuggestionModalProps) {
  const { profile, user } = useAuthStore();
  const { isPro } = useSubscriptionStore();
  const showToast = useToastStore((s) => s.showToast);
  const [goal, setGoal] = useState<Goal>('Build Muscle');
  const [experience, setExperience] = useState<Experience>("Beginner");
  const [location, setLocation] = useState<Location>("Gym");
  const [equipment, setEquipment] = useState("");
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>("Full Body");
  const [duration, setDuration] = useState<Duration>(45);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<WorkoutSuggestion | null>(null);
  const [starting, setStarting] = useState(false);

  const buildPrompt = () => {
    const parts: string[] = [
      `Goal: ${goal}`,
      `Experience level: ${experience}`,
      `Training location: ${location}`,
      `Target muscle group: ${muscleGroup}`,
      `Workout duration: ${duration} minutes`,
    ];
    if (equipment.trim()) {
      parts.push(`Available equipment: ${equipment.trim()}`);
    } else if (location === "No Equipment") {
      parts.push("Available equipment: bodyweight only");
    } else if (location === "Home") {
      parts.push("Available equipment: basic home equipment (dumbbells, resistance bands)");
    } else {
      parts.push("Available equipment: full gym");
    }
    return parts.join("\n");
  };

  const handleGenerate = async () => {
    if (loading) return;
    if (!isPro && user && !canUseFreeFeature('workout', user.id, isPro)) {
      setError('You have reached your 2 free workout generations. Upgrade to Pro to keep going.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuggestion(null);
    try {
      const result = await getWorkoutSuggestion(buildPrompt(), profile);
      if (!result.exercises || !Array.isArray(result.exercises)) {
        throw new Error('Invalid workout format received');
      }

      if (!isPro && user) {
        const recorded = recordSuccessfulFeatureUsage('workout', user.id, isPro);
        if (!recorded) {
          setError('You have reached your 2 free workout generations. Upgrade to Pro to keep going.');
          return;
        }
      }

      setSuggestion(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate workout');
    } finally {
      setLoading(false);
    }
  };

  const handleStart = async () => {
    if (!suggestion || starting) return;
    setStarting(true);
    try {
      await onStartWorkout(suggestion.title, suggestion.exercises);
      showToast("success", "Workout started with AI exercises!");
      handleClose();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to start workout");
    } finally {
      setStarting(false);
    }
  };

  const handleClose = () => {
    onClose();
    setSuggestion(null);
    setError(null);
    setEquipment("");
  };

  return (
    <Modal open={open} onClose={handleClose} title="AI Workout Builder">
      <div className="space-y-4">
        {!suggestion && (
          <>
            <div>
              <SectionLabel>Goal</SectionLabel>
              <div className="flex flex-wrap gap-2">
                {goals.map((g) => (
                  <Chip key={g} label={g} selected={goal === g} onClick={() => setGoal(g)} />
                ))}
              </div>
            </div>

            <div>
              <SectionLabel>Experience</SectionLabel>
              <div className="flex flex-wrap gap-2">
                {experiences.map((e) => (
                  <Chip key={e} label={e} selected={experience === e} onClick={() => setExperience(e)} />
                ))}
              </div>
            </div>

            <div>
              <SectionLabel>Training Location</SectionLabel>
              <div className="flex flex-wrap gap-2">
                {locations.map((l) => (
                  <Chip key={l} label={l} selected={location === l} onClick={() => setLocation(l)} />
                ))}
              </div>
            </div>

            <div>
              <SectionLabel>Target Muscle Group</SectionLabel>
              <div className="flex flex-wrap gap-2">
                {muscleGroups.map((m) => (
                  <Chip key={m} label={m} selected={muscleGroup === m} onClick={() => setMuscleGroup(m)} />
                ))}
              </div>
            </div>

            <div>
              <SectionLabel>Available Equipment (optional)</SectionLabel>
              <input
                type="text"
                placeholder="e.g. dumbbells, barbell, kettlebell"
                value={equipment}
                onChange={(e) => setEquipment(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <SectionLabel>Duration</SectionLabel>
              <div className="flex flex-wrap gap-2">
                {durations.map((d) => (
                  <Chip
                    key={d}
                    label={`${d} min`}
                    selected={duration === d}
                    onClick={() => setDuration(d)}
                  />
                ))}
              </div>
            </div>

            <button
              onClick={handleGenerate}
              disabled={loading}
              className="btn-primary flex items-center justify-center gap-2 w-full"
            >
              {loading ? (
                <>
                  <Spinner size={18} className="text-white" />
                  Generating workout...
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  Generate Workout
                </>
              )}
            </button>

            {error && (
              <p className="text-error text-sm text-center bg-error/10 rounded-2xl px-4 py-3">
                {error}
              </p>
            )}
          </>
        )}

        {suggestion && (
          <div className="space-y-4">
            {/* Header */}
            <div className="card-elevated space-y-2">
              <div className="flex items-start gap-2">
                <div className="w-10 h-10 rounded-xl bg-brand-500/20 flex items-center justify-center shrink-0">
                  <Dumbbell size={20} className="text-brand-400" />
                </div>
                <div className="flex-1">
                  <h3 className="text-white font-bold">{suggestion.title}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-surface-200 text-xs mt-1">
                    <span className="flex items-center gap-1">
                      <Target size={12} />
                      {suggestion.goal}
                    </span>
                    <span className="flex items-center gap-1">
                      <Flame size={12} />
                      {suggestion.difficulty}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={12} />
                      {suggestion.estimated_duration_min ?? duration} min
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Warm-up */}
            {suggestion.warmup && (
              <div className="card-elevated">
                <div className="flex items-center gap-2 mb-2">
                  <Heart size={16} className="text-brand-400" />
                  <h4 className="text-white text-sm font-medium">Warm-up</h4>
                </div>
                <p className="text-surface-200 text-xs whitespace-pre-wrap">{suggestion.warmup}</p>
              </div>
            )}

            {/* Exercises */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <ListChecks size={16} className="text-brand-400" />
                <h4 className="text-white text-sm font-medium">
                  Exercises ({suggestion.exercises.length})
                </h4>
              </div>
              <div className="space-y-2">
                {suggestion.exercises.map((ex, i) => (
                  <div key={i} className="card-elevated space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-white text-sm font-medium">
                        {i + 1}. {ex.name}
                      </p>
                      <div className="flex items-center gap-2 text-xs shrink-0">
                        <span className="bg-brand-500/10 text-brand-400 px-2 py-0.5 rounded-lg font-medium">
                          {ex.sets ?? 0} sets
                        </span>
                        <span className="bg-surface-800 text-surface-100 px-2 py-0.5 rounded-lg">
                          {ex.reps}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-surface-200 text-xs">
                      <span className="flex items-center gap-1">
                        <Clock size={11} />
                        {ex.rest_seconds ?? 0}s rest
                      </span>
                    </div>
                    {ex.instructions && (
                      <p className="text-surface-200 text-xs">{ex.instructions}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Cool-down */}
            {suggestion.cooldown && (
              <div className="card-elevated">
                <div className="flex items-center gap-2 mb-2">
                  <Heart size={16} className="text-brand-400" />
                  <h4 className="text-white text-sm font-medium">Cool-down</h4>
                </div>
                <p className="text-surface-200 text-xs whitespace-pre-wrap">{suggestion.cooldown}</p>
              </div>
            )}

            {/* Safety note */}
            {suggestion.safety_note && (
              <div className="flex items-start gap-2 bg-accent-amber/10 border border-accent-amber/30 rounded-2xl px-4 py-3">
                <AlertTriangle size={16} className="text-accent-amber shrink-0 mt-0.5" />
                <p className="text-surface-100 text-xs">{suggestion.safety_note}</p>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-1">
              <button
                onClick={() => setSuggestion(null)}
                className="btn-secondary flex-1 flex items-center justify-center gap-2"
              >
                <Minus size={16} />
                Back
              </button>
              <button
                onClick={handleStart}
                disabled={starting}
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
                    Start Workout
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
