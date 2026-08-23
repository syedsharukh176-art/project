import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Target,
  Activity,
  Footprints,
  Check,
} from 'lucide-react';
import { Spinner } from '@/components/ui/Spinner';
import { useToastStore } from '@/stores/toast';
import { useAuthStore } from '@/stores/auth';
import { supabase } from '@/lib/supabase';
import type {
  Gender,
  FitnessGoal,
  ActivityLevel,
} from '@/lib/types';

interface OnboardingProps {
  onComplete: () => void;
  onBack: () => void;
}

const TOTAL_STEPS = 5;

const goals: { value: FitnessGoal; label: string; icon: string }[] = [
  { value: 'lose_weight', label: 'Lose Weight', icon: '🔥' },
  { value: 'lose_fat', label: 'Lose Fat', icon: '🔥' },
  { value: 'maintain_weight', label: 'Maintain Weight', icon: '⚖️' },
  { value: 'build_muscle', label: 'Build Muscle', icon: '💪' },
  { value: 'body_recomposition', label: 'Body Recomposition', icon: '🔄' },
  { value: 'improve_fitness', label: 'Improve Fitness', icon: '🏃' },
];

const activityLevels: { value: ActivityLevel; label: string; desc: string }[] = [
  { value: 'sedentary', label: 'Sedentary', desc: 'Little or no exercise' },
  { value: 'light', label: 'Light', desc: 'Exercise 1-3 days/week' },
  { value: 'moderate', label: 'Moderate', desc: 'Exercise 3-5 days/week' },
  { value: 'active', label: 'Active', desc: 'Exercise 6-7 days/week' },
  { value: 'very_active', label: 'Very Active', desc: 'Hard daily exercise' },
];

const genders: { value: Gender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export function Onboarding({ onComplete, onBack }: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [goal, setGoal] = useState<FitnessGoal | null>(null);
  const [activity, setActivity] = useState<ActivityLevel | null>(null);
  const [stepGoal, setStepGoal] = useState('10000');
  const [submitting, setSubmitting] = useState(false);
  const showToast = useToastStore((s) => s.showToast);
  const { user, refreshProfile } = useAuthStore();

  const canProceed = (): boolean => {
    switch (step) {
      case 0:
        return (
          !!age &&
          parseInt(age) >= 10 &&
          parseInt(age) <= 100 &&
          gender !== null
        );
      case 1:
        return (
          !!height &&
          parseInt(height) >= 100 &&
          parseInt(height) <= 250 &&
          !!weight &&
          parseFloat(weight) >= 30 &&
          parseFloat(weight) <= 300
        );
      case 2:
        return goal !== null;
      case 3:
        return activity !== null;
      case 4:
        return (
          !!stepGoal &&
          parseInt(stepGoal) >= 1000 &&
          parseInt(stepGoal) <= 50000
        );
      default:
        return false;
    }
  };

  const handleNext = () => {
    if (step < TOTAL_STEPS - 1) {
      setStep(step + 1);
    } else {
      handleComplete();
    }
  };

  const handleComplete = async () => {
    if (!user) return;
    setSubmitting(true);

    // Calculate calorie target using Mifflin-St Jeor equation
    const ageNum = parseInt(age);
    const heightNum = parseInt(height);
    const weightNum = parseFloat(weight);

    let bmr: number;
    if (gender === 'male') {
      bmr = 10 * weightNum + 6.25 * heightNum - 5 * ageNum + 5;
    } else if (gender === 'female') {
      bmr = 10 * weightNum + 6.25 * heightNum - 5 * ageNum - 161;
    } else {
      bmr = 10 * weightNum + 6.25 * heightNum - 5 * ageNum - 78;
    }

    const activityMultipliers: Record<ActivityLevel, number> = {
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      active: 1.725,
      very_active: 1.9,
    };

    let tdee = bmr * activityMultipliers[activity!];

    // Adjust for goal
    if (goal === 'lose_weight') tdee -= 500;
    if (goal === 'lose_fat') tdee -= 400;
    if (goal === 'build_muscle') tdee += 300;
    if (goal === 'body_recomposition') tdee -= 200;

    const calorieTarget = Math.round(Math.max(1200, tdee));
    let proteinRatio = 0.3;
    let carbsRatio = 0.4;
    let fatRatio = 0.3;
    if (goal === 'body_recomposition') {
      proteinRatio = 0.35;
      carbsRatio = 0.35;
      fatRatio = 0.3;
    }
    if (goal === 'lose_fat') {
      proteinRatio = 0.35;
      carbsRatio = 0.35;
      fatRatio = 0.3;
    }
    const proteinTarget = Math.round((calorieTarget * proteinRatio) / 4);
    const carbsTarget = Math.round((calorieTarget * carbsRatio) / 4);
    const fatTarget = Math.round((calorieTarget * fatRatio) / 9);

    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          age: ageNum,
          gender,
          height_cm: heightNum,
          weight_kg: weightNum,
          fitness_goal: goal,
          activity_level: activity,
          daily_step_goal: parseInt(stepGoal),
          calorie_target: calorieTarget,
          protein_target_g: proteinTarget,
          carbs_target_g: carbsTarget,
          fat_target_g: fatTarget,
          onboarding_completed: true,
        })
        .eq('id', user.id);

      if (error) throw error;

      // Also create initial weight entry
      await supabase.from('weight_entries').insert({
        weight_kg: weightNum,
      });

      // Create free subscription
      await supabase.from('subscriptions').insert({
        plan: 'free',
        status: 'active',
      });

      await refreshProfile();
      showToast('success', 'Profile setup complete!');
      onComplete();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to save profile';
      showToast('error', message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-950 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-6 pt-6 pb-4">
        {step > 0 ? (
          <button
            onClick={() => setStep(step - 1)}
            className="w-10 h-10 rounded-full bg-surface-800 flex items-center justify-center text-surface-100 hover:bg-surface-700 transition-colors"
          >
            <ChevronLeft size={22} />
          </button>
        ) : (
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-surface-800 flex items-center justify-center text-surface-100 hover:bg-surface-700 transition-colors"
          >
            <ChevronLeft size={22} />
          </button>
        )}
        <span className="text-surface-200 text-sm font-medium">
          Step {step + 1} of {TOTAL_STEPS}
        </span>
        <div className="w-10" />
      </div>

      {/* Progress dots */}
      <div className="flex items-center justify-center gap-2 pb-6">
        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === step
                ? 'w-8 bg-brand-500'
                : i < step
                  ? 'w-6 bg-brand-700'
                  : 'w-6 bg-surface-800'
            }`}
          />
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 px-6 pb-8 overflow-y-auto">
        {step === 0 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">
                Tell us about you
              </h2>
              <p className="text-surface-200 text-sm">
                This helps us personalize your experience
              </p>
            </div>
            <div>
              <label className="text-surface-100 text-sm font-medium mb-2 block">
                Age
              </label>
              <input
                type="number"
                inputMode="numeric"
                placeholder="e.g. 25"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="input-field"
                min={10}
                max={100}
              />
            </div>
            <div>
              <label className="text-surface-100 text-sm font-medium mb-2 block">
                Gender
              </label>
              <div className="grid grid-cols-2 gap-3">
                {genders.map((g) => (
                  <button
                    key={g.value}
                    onClick={() => setGender(g.value)}
                    className={`rounded-2xl py-3.5 px-4 text-sm font-medium border transition-all ${
                      gender === g.value
                        ? 'bg-brand-500/10 border-brand-500 text-brand-400'
                        : 'bg-surface-850 border-surface-700 text-surface-200 hover:border-surface-700'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">
                Your measurements
              </h2>
              <p className="text-surface-200 text-sm">
                Used to calculate your calorie targets
              </p>
            </div>
            <div>
              <label className="text-surface-100 text-sm font-medium mb-2 block">
                Height (cm)
              </label>
              <input
                type="number"
                inputMode="numeric"
                placeholder="e.g. 175"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="input-field"
                min={100}
                max={250}
              />
            </div>
            <div>
              <label className="text-surface-100 text-sm font-medium mb-2 block">
                Weight (kg)
              </label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="e.g. 70"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="input-field"
                min={30}
                max={300}
                step={0.1}
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Target size={24} className="text-brand-400" />
                <h2 className="text-2xl font-bold text-white">
                  What's your goal?
                </h2>
              </div>
              <p className="text-surface-200 text-sm">
                We'll tailor your plan to help you reach it
              </p>
            </div>
            <div className="space-y-3">
              {goals.map((g) => (
                <button
                  key={g.value}
                  onClick={() => setGoal(g.value)}
                  className={`w-full flex items-center gap-4 rounded-2xl py-4 px-5 border transition-all text-left ${
                    goal === g.value
                      ? 'bg-brand-500/10 border-brand-500'
                      : 'bg-surface-850 border-surface-700 hover:border-surface-700'
                  }`}
                >
                  <span className="text-2xl">{g.icon}</span>
                  <span
                    className={`flex-1 font-medium ${
                      goal === g.value
                        ? 'text-brand-400'
                        : 'text-surface-100'
                    }`}
                  >
                    {g.label}
                  </span>
                  {goal === g.value && (
                    <Check size={20} className="text-brand-400" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Activity size={24} className="text-brand-400" />
                <h2 className="text-2xl font-bold text-white">
                  Activity level
                </h2>
              </div>
              <p className="text-surface-200 text-sm">
                How active are you on a typical week?
              </p>
            </div>
            <div className="space-y-3">
              {activityLevels.map((a) => (
                <button
                  key={a.value}
                  onClick={() => setActivity(a.value)}
                  className={`w-full rounded-2xl py-4 px-5 border transition-all text-left ${
                    activity === a.value
                      ? 'bg-brand-500/10 border-brand-500'
                      : 'bg-surface-850 border-surface-700 hover:border-surface-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p
                        className={`font-medium ${
                          activity === a.value
                            ? 'text-brand-400'
                            : 'text-surface-100'
                        }`}
                      >
                        {a.label}
                      </p>
                      <p className="text-surface-200 text-xs mt-0.5">
                        {a.desc}
                      </p>
                    </div>
                    {activity === a.value && (
                      <Check size={20} className="text-brand-400" />
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6 animate-fade-in">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Footprints size={24} className="text-brand-400" />
                <h2 className="text-2xl font-bold text-white">
                  Daily step goal
                </h2>
              </div>
              <p className="text-surface-200 text-sm">
                Set a target you can stick to
              </p>
            </div>
            <div>
              <input
                type="number"
                inputMode="numeric"
                placeholder="10000"
                value={stepGoal}
                onChange={(e) => setStepGoal(e.target.value)}
                className="input-field text-center text-2xl font-bold"
                min={1000}
                max={50000}
                step={500}
              />
              <div className="flex items-center justify-center gap-3 mt-4">
                {[5000, 8000, 10000, 12000, 15000].map((v) => (
                  <button
                    key={v}
                    onClick={() => setStepGoal(String(v))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                      stepGoal === String(v)
                        ? 'bg-brand-500/10 border-brand-500 text-brand-400'
                        : 'bg-surface-850 border-surface-700 text-surface-200'
                    }`}
                  >
                    {v.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-6 pb-8 pt-2">
        <button
          onClick={handleNext}
          disabled={!canProceed() || submitting}
          className="btn-primary flex items-center justify-center gap-2"
        >
          {submitting ? (
            <>
              <Spinner size={18} className="text-white" />
              Setting up...
            </>
          ) : step === TOTAL_STEPS - 1 ? (
            'Complete Setup'
          ) : (
            <>
              Continue
              <ChevronRight size={20} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
