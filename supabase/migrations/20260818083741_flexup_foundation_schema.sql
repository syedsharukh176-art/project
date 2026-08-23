/*
# FlexUp Foundation Schema

## Overview
Creates the core data model for the FlexUp fitness app. This is the foundation phase:
authentication, onboarding, profile, workouts, nutrition, steps, weight tracking, AI coach
conversation storage, and subscription/entitlement architecture.

All user-owned tables use a `user_id` column defaulting to `auth.uid()` and are protected
with Row Level Security (owner-scoped CRUD policies). Each table has 4 policies
(select/insert/update/delete) scoped to `authenticated`.

## New Tables
1. `profiles` — extends auth.users with onboarding + demographic data
2. `workouts` — workout definitions/templates
3. `workout_sessions` — logged workout completions
4. `exercises` — exercises within a workout session (scoped through parent)
5. `meals` — nutrition log entries
6. `weight_entries` — weight tracking over time
7. `step_records` — daily step counts (manual entry in this phase)
8. `ai_conversations` — AI coach chat message history
9. `subscriptions` — entitlement / plan state (no payment processing in this phase)

## Security
- RLS enabled on every table.
- Owner-scoped CRUD policies on all user-owned tables (authenticated only).
- exercises is scoped through its parent workout_session's user_id.
*/

-- PROFILES
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  phone text,
  avatar_url text,
  age integer,
  gender text CHECK (gender IN ('male','female','other','prefer_not_to_say')),
  height_cm numeric,
  weight_kg numeric,
  fitness_goal text CHECK (fitness_goal IN ('lose_weight','maintain_weight','build_muscle','improve_fitness')),
  activity_level text CHECK (activity_level IN ('sedentary','light','moderate','active','very_active')),
  daily_step_goal integer DEFAULT 10000,
  calorie_target integer,
  protein_target_g integer,
  carbs_target_g integer,
  fat_target_g integer,
  onboarding_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_profile" ON profiles;
CREATE POLICY "select_own_profile" ON profiles FOR SELECT
  TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "insert_own_profile" ON profiles;
CREATE POLICY "insert_own_profile" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_profile" ON profiles;
CREATE POLICY "update_own_profile" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "delete_own_profile" ON profiles;
CREATE POLICY "delete_own_profile" ON profiles FOR DELETE
  TO authenticated USING (auth.uid() = id);

-- WORKOUTS
CREATE TABLE IF NOT EXISTS workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  day_of_week text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE workouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_workouts" ON workouts;
CREATE POLICY "select_own_workouts" ON workouts FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_workouts" ON workouts;
CREATE POLICY "insert_own_workouts" ON workouts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_workouts" ON workouts;
CREATE POLICY "update_own_workouts" ON workouts FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_workouts" ON workouts;
CREATE POLICY "delete_own_workouts" ON workouts FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- WORKOUT_SESSIONS
CREATE TABLE IF NOT EXISTS workout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_id uuid REFERENCES workouts(id) ON DELETE SET NULL,
  name text NOT NULL,
  started_at timestamptz DEFAULT now(),
  ended_at timestamptz,
  duration_sec integer,
  notes text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE workout_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_workout_sessions" ON workout_sessions;
CREATE POLICY "select_own_workout_sessions" ON workout_sessions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_workout_sessions" ON workout_sessions;
CREATE POLICY "insert_own_workout_sessions" ON workout_sessions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_workout_sessions" ON workout_sessions;
CREATE POLICY "update_own_workout_sessions" ON workout_sessions FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_workout_sessions" ON workout_sessions;
CREATE POLICY "delete_own_workout_sessions" ON workout_sessions FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- EXERCISES (scoped through workout_sessions)
CREATE TABLE IF NOT EXISTS exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workout_session_id uuid NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  name text NOT NULL,
  sets integer,
  reps integer,
  weight_kg numeric,
  duration_sec integer,
  rest_sec integer,
  order_index integer DEFAULT 0
);

ALTER TABLE exercises ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_exercises" ON exercises;
CREATE POLICY "select_own_exercises" ON exercises FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM workout_sessions WHERE workout_sessions.id = exercises.workout_session_id AND workout_sessions.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "insert_own_exercises" ON exercises;
CREATE POLICY "insert_own_exercises" ON exercises FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM workout_sessions WHERE workout_sessions.id = exercises.workout_session_id AND workout_sessions.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "update_own_exercises" ON exercises;
CREATE POLICY "update_own_exercises" ON exercises FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM workout_sessions WHERE workout_sessions.id = exercises.workout_session_id AND workout_sessions.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM workout_sessions WHERE workout_sessions.id = exercises.workout_session_id AND workout_sessions.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "delete_own_exercises" ON exercises;
CREATE POLICY "delete_own_exercises" ON exercises FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM workout_sessions WHERE workout_sessions.id = exercises.workout_session_id AND workout_sessions.user_id = auth.uid())
  );

-- MEALS
CREATE TABLE IF NOT EXISTS meals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  meal_type text NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner','snack')),
  name text NOT NULL,
  calories integer NOT NULL DEFAULT 0,
  protein_g numeric DEFAULT 0,
  carbs_g numeric DEFAULT 0,
  fat_g numeric DEFAULT 0,
  logged_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE meals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_meals" ON meals;
CREATE POLICY "select_own_meals" ON meals FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_meals" ON meals;
CREATE POLICY "insert_own_meals" ON meals FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_meals" ON meals;
CREATE POLICY "update_own_meals" ON meals FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_meals" ON meals;
CREATE POLICY "delete_own_meals" ON meals FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- WEIGHT_ENTRIES
CREATE TABLE IF NOT EXISTS weight_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  weight_kg numeric NOT NULL,
  recorded_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE weight_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_weight_entries" ON weight_entries;
CREATE POLICY "select_own_weight_entries" ON weight_entries FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_weight_entries" ON weight_entries;
CREATE POLICY "insert_own_weight_entries" ON weight_entries FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_weight_entries" ON weight_entries;
CREATE POLICY "update_own_weight_entries" ON weight_entries FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_weight_entries" ON weight_entries;
CREATE POLICY "delete_own_weight_entries" ON weight_entries FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- STEP_RECORDS
CREATE TABLE IF NOT EXISTS step_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  steps integer NOT NULL DEFAULT 0,
  recorded_at date NOT NULL DEFAULT CURRENT_DATE,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','auto')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, recorded_at)
);

ALTER TABLE step_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_step_records" ON step_records;
CREATE POLICY "select_own_step_records" ON step_records FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_step_records" ON step_records;
CREATE POLICY "insert_own_step_records" ON step_records FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_step_records" ON step_records;
CREATE POLICY "update_own_step_records" ON step_records FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_step_records" ON step_records;
CREATE POLICY "delete_own_step_records" ON step_records FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- AI_CONVERSATIONS
CREATE TABLE IF NOT EXISTS ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  status text NOT NULL DEFAULT 'delivered' CHECK (status IN ('sent','delivered','error')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_ai_conversations" ON ai_conversations;
CREATE POLICY "select_own_ai_conversations" ON ai_conversations FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_ai_conversations" ON ai_conversations;
CREATE POLICY "insert_own_ai_conversations" ON ai_conversations FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_ai_conversations" ON ai_conversations;
CREATE POLICY "update_own_ai_conversations" ON ai_conversations FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_ai_conversations" ON ai_conversations;
CREATE POLICY "delete_own_ai_conversations" ON ai_conversations FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- SUBSCRIPTIONS
CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','canceled','expired')),
  billing_cycle text CHECK (billing_cycle IN ('monthly','yearly')),
  current_period_end timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_subscriptions" ON subscriptions;
CREATE POLICY "select_own_subscriptions" ON subscriptions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_subscriptions" ON subscriptions;
CREATE POLICY "insert_own_subscriptions" ON subscriptions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_subscriptions" ON subscriptions;
CREATE POLICY "update_own_subscriptions" ON subscriptions FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_subscriptions" ON subscriptions;
CREATE POLICY "delete_own_subscriptions" ON subscriptions FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_workouts_user_id ON workouts(user_id);
CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_id ON workout_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_exercises_session_id ON exercises(workout_session_id);
CREATE INDEX IF NOT EXISTS idx_meals_user_id_logged_at ON meals(user_id, logged_at);
CREATE INDEX IF NOT EXISTS idx_weight_entries_user_id_recorded_at ON weight_entries(user_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_step_records_user_id_recorded_at ON step_records(user_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_id_created_at ON ai_conversations(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);

-- UPDATED_AT TRIGGER for profiles and subscriptions
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS profiles_updated_at ON profiles;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS subscriptions_updated_at ON subscriptions;
CREATE TRIGGER subscriptions_updated_at BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();