import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/stores/auth";
import { startOfDay, endOfDay, todayISO } from "@/lib/utils";
import type {
  Meal,
  WorkoutSession,
  StepRecord,
  WeightEntry,
  Profile,
  Exercise,
} from "@/lib/types";

function toLocalDateStr(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

interface TodayData {
  meals: Meal[];
  steps: StepRecord | null;
  workoutSessions: WorkoutSession[];
  latestWeight: WeightEntry | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useTodayData(): TodayData {
  const { user } = useAuthStore();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [steps, setSteps] = useState<StepRecord | null>(null);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>([]);
  const [latestWeight, setLatestWeight] = useState<WeightEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const dayStart = startOfDay().toISOString();
      const dayEnd = endOfDay().toISOString();
      const today = todayISO();

      const [mealsRes, stepsRes, workoutsRes, weightRes] = await Promise.all([
        supabase
          .from("meals")
          .select("*")
          .eq("user_id", user.id)
          .gte("logged_at", dayStart)
          .lte("logged_at", dayEnd)
          .order("logged_at", { ascending: true }),
        supabase
          .from("step_records")
          .select("*")
          .eq("user_id", user.id)
          .eq("recorded_at", today)
          .maybeSingle(),
        supabase
          .from("workout_sessions")
          .select("*")
          .eq("user_id", user.id)
          .gte("started_at", dayStart)
          .lte("started_at", dayEnd)
          .order("started_at", { ascending: false }),
        supabase
          .from("weight_entries")
          .select("*")
          .eq("user_id", user.id)
          .order("recorded_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (mealsRes.error) throw mealsRes.error;
      if (stepsRes.error) throw stepsRes.error;
      if (workoutsRes.error) throw workoutsRes.error;
      if (weightRes.error) throw weightRes.error;

      setMeals(mealsRes.data ?? []);
      setSteps(stepsRes.data ?? null);
      setWorkoutSessions(workoutsRes.data ?? []);
      setLatestWeight(weightRes.data ?? null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load data";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return {
    meals,
    steps,
    workoutSessions,
    latestWeight,
    loading,
    error,
    refetch: fetch,
  };
}

interface NutritionTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function calculateNutritionTotals(meals: Meal[]): NutritionTotals {
  return meals.reduce(
    (acc, meal) => ({
      calories: acc.calories + meal.calories,
      protein: acc.protein + (meal.protein_g ?? 0),
      carbs: acc.carbs + (meal.carbs_g ?? 0),
      fat: acc.fat + (meal.fat_g ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

export function useProfile(): {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
} {
  const { profile, profileLoading, refreshProfile, error } = useAuthStore();
  return {
    profile,
    loading: profileLoading,
    error,
    refetch: refreshProfile,
  };
}

export function useStreak(): { streak: number; loading: boolean } {
  const { user } = useAuthStore();
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const [workouts, meals, steps] = await Promise.all([
          supabase
            .from("workout_sessions")
            .select("started_at")
            .eq("user_id", user.id),
          supabase
            .from("meals")
            .select("logged_at")
            .eq("user_id", user.id),
          supabase
            .from("step_records")
            .select("recorded_at")
            .eq("user_id", user.id),
        ]);

        const activeDates = new Set<string>();
        workouts.data?.forEach((w: { started_at: string }) =>
          activeDates.add(toLocalDateStr(w.started_at))
        );
        meals.data?.forEach((m: { logged_at: string }) =>
          activeDates.add(toLocalDateStr(m.logged_at))
        );
        steps.data?.forEach((s: { recorded_at: string }) =>
          activeDates.add(s.recorded_at)
        );

        let count = 0;
        const date = new Date();

        if (!activeDates.has(toLocalDateStr(date))) {
          date.setDate(date.getDate() - 1);
          if (!activeDates.has(toLocalDateStr(date))) {
            setStreak(0);
            return;
          }
        }

        while (activeDates.has(toLocalDateStr(date))) {
          count++;
          date.setDate(date.getDate() - 1);
        }
        setStreak(count);
      } catch {
        setStreak(0);
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  return { streak, loading };
}

export function useWorkoutVolume(): {
  totalVolume: number;
  totalSets: number;
  totalWorkouts: number;
  loading: boolean;
} {
  const { user } = useAuthStore();
  const [totalVolume, setTotalVolume] = useState(0);
  const [totalSets, setTotalSets] = useState(0);
  const [totalWorkouts, setTotalWorkouts] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const { data: sessions, error } = await supabase
          .from("workout_sessions")
          .select("id, ended_at")
          .eq("user_id", user.id)
          .not("ended_at", "is", null);

        if (error) throw error;
        setTotalWorkouts(sessions?.length ?? 0);

        if (!sessions?.length) {
          setTotalVolume(0);
          setTotalSets(0);
          return;
        }

        const sessionIds = sessions.map((s) => s.id);
        const { data: exercises, error: exErr } = await supabase
          .from("exercises")
          .select("sets, reps, weight_kg")
          .in("workout_session_id", sessionIds);

        if (exErr) throw exErr;

        let volume = 0;
        let sets = 0;
        exercises?.forEach((ex: Pick<Exercise, "sets" | "reps" | "weight_kg">) => {
          const s = ex.sets ?? 0;
          const r = ex.reps ?? 0;
          const w = ex.weight_kg ?? 0;
          volume += s * r * w;
          sets += s;
        });
        setTotalVolume(Math.round(volume));
        setTotalSets(sets);
      } catch {
        setTotalVolume(0);
        setTotalSets(0);
        setTotalWorkouts(0);
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  return { totalVolume, totalSets, totalWorkouts, loading };
}
