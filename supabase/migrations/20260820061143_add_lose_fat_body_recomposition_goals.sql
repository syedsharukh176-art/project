ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_fitness_goal_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_fitness_goal_check
  CHECK (fitness_goal IN ('lose_weight','lose_fat','maintain_weight','build_muscle','body_recomposition','improve_fitness'));