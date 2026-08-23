import { supabase } from "@/lib/supabase";
import type { Profile, AiConversation } from "@/lib/types";

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini-ai`;

async function getAuthHeaders(): Promise<HeadersInit> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Not authenticated");
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.access_token}`,
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  };
}

function profileToContext(profile: Profile | null) {
  if (!profile) return null;
  return {
    full_name: profile.full_name,
    age: profile.age,
    gender: profile.gender,
    height_cm: profile.height_cm,
    weight_kg: profile.weight_kg,
    fitness_goal: profile.fitness_goal,
    activity_level: profile.activity_level,
    calorie_target: profile.calorie_target,
    protein_target_g: profile.protein_target_g,
    carbs_target_g: profile.carbs_target_g,
    fat_target_g: profile.fat_target_g,
    daily_step_goal: profile.daily_step_goal,
  };
}

export async function sendChatMessage(
  message: string,
  history: AiConversation[],
  profile: Profile | null
): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch(FUNCTION_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      type: "chat",
      message,
      history: history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
      profile: profileToContext(profile),
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      data.error ||
        "Sorry, I'm having trouble connecting right now. Please try again."
    );
  }
  const data = await res.json();
  return data.response;
}

export interface MealSuggestion {
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  description: string;
}

export async function getMealSuggestions(
  message: string,
  profile: Profile | null
): Promise<MealSuggestion[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(FUNCTION_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      type: "meal-suggestion",
      message,
      profile: profileToContext(profile),
    }),
  });
  if (!res.ok) throw new Error("Failed to get meal suggestions");
  const data = await res.json();
  try {
    return JSON.parse(data.response);
  } catch {
    const match = data.response.match(/\[[\s\S]*\]/);
    if (match) return JSON.parse(match[0]);
    throw new Error("Could not parse meal suggestions");
  }
}

export interface PhotoAnalysis {
  foods: string[];
  serving_size: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  description: string;
}

export async function analyzeMealPhoto(
  imageBase64: string,
  mimeType: string,
  profile: Profile | null
): Promise<PhotoAnalysis> {
  const headers = await getAuthHeaders();
  const res = await fetch(FUNCTION_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      type: "photo-analysis",
      image: imageBase64,
      mimeType,
      profile: profileToContext(profile),
    }),
  });
  if (!res.ok) throw new Error("Failed to analyze photo");
  const data = await res.json();
  try {
    return JSON.parse(data.response);
  } catch {
    const match = data.response.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error("Could not parse photo analysis");
  }
}

export interface SuggestedExercise {
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  instructions: string;
}

export interface WorkoutSuggestion {
  title: string;
  goal: string;
  difficulty: string;
  estimated_duration_min: number;
  warmup: string;
  exercises: SuggestedExercise[];
  cooldown: string;
  safety_note: string;
}

export async function getWorkoutSuggestion(
  preferences: string,
  profile: Profile | null
): Promise<WorkoutSuggestion> {
  const headers = await getAuthHeaders();
  const res = await fetch(FUNCTION_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      type: "workout-suggestion",
      message: preferences,
      profile: profileToContext(profile),
    }),
  });
  if (!res.ok) throw new Error("Failed to get workout suggestion");
  const data = await res.json();
  try {
    return JSON.parse(data.response);
  } catch {
    const match = data.response.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error("Could not parse workout suggestion");
  }
}
