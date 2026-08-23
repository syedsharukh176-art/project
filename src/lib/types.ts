// Database types matching the FlexUp Supabase schema.

export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export type FitnessGoal =
  | 'lose_weight'
  | 'lose_fat'
  | 'maintain_weight'
  | 'build_muscle'
  | 'body_recomposition'
  | 'improve_fitness';

export type ActivityLevel =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type ChatRole = 'user' | 'assistant';
export type ChatStatus = 'sent' | 'delivered' | 'error';

export type Plan = 'free' | 'pro';
export type SubscriptionStatus = 'active' | 'canceled' | 'expired' | 'past_due';
export type BillingCycle = 'monthly' | 'yearly';

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  age: number | null;
  gender: Gender | null;
  height_cm: number | null;
  weight_kg: number | null;
  fitness_goal: FitnessGoal | null;
  activity_level: ActivityLevel | null;
  daily_step_goal: number | null;
  calorie_target: number | null;
  protein_target_g: number | null;
  carbs_target_g: number | null;
  fat_target_g: number | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Workout {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  day_of_week: string | null;
  created_at: string;
}

export interface WorkoutSession {
  id: string;
  user_id: string;
  workout_id: string | null;
  name: string;
  started_at: string;
  ended_at: string | null;
  duration_sec: number | null;
  notes: string | null;
  created_at: string;
}

export interface Exercise {
  id: string;
  workout_session_id: string;
  name: string;
  sets: number | null;
  reps: number | null;
  weight_kg: number | null;
  duration_sec: number | null;
  rest_sec: number | null;
  order_index: number;
}

export interface Meal {
  id: string;
  user_id: string;
  meal_type: MealType;
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  logged_at: string;
  created_at: string;
}

export interface WeightEntry {
  id: string;
  user_id: string;
  weight_kg: number;
  recorded_at: string;
  created_at: string;
}

export interface StepRecord {
  id: string;
  user_id: string;
  steps: number;
  recorded_at: string;
  source: 'manual' | 'auto';
  created_at: string;
}

export interface AiConversation {
  id: string;
  user_id: string;
  role: ChatRole;
  content: string;
  status: ChatStatus;
  created_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan: Plan;
  status: SubscriptionStatus;
  billing_cycle: BillingCycle | null;
  current_period_end: string | null;
  provider: string | null;
  provider_subscription_id: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  started_at: string | null;
  created_at: string;
  updated_at: string;
}

// Insert types (omit server-generated fields)
export type ProfileInsert = Partial<Omit<Profile, 'created_at' | 'updated_at'>> & {
  id: string;
};

export type MealInsert = {
  meal_type: MealType;
  name: string;
  calories: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  logged_at?: string;
};

export type WeightEntryInsert = {
  weight_kg: number;
  recorded_at?: string;
};

export type StepRecordInsert = {
  steps: number;
  recorded_at?: string;
  source?: 'manual' | 'auto';
};

export type WorkoutSessionInsert = {
  name: string;
  workout_id?: string | null;
  started_at?: string;
  ended_at?: string | null;
  duration_sec?: number | null;
  notes?: string | null;
};

export type AiConversationInsert = {
  role: ChatRole;
  content: string;
  status?: ChatStatus;
};
