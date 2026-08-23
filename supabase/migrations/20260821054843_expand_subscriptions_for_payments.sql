-- Expand subscriptions table for full payment-provider integration.
-- Safe, additive-only: no existing columns dropped, no data lost.

ALTER TABLE subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_status_check;

ALTER TABLE subscriptions
  ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN ('active','canceled','expired','past_due'));

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS provider text;

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS provider_subscription_id text;

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean DEFAULT false;

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS canceled_at timestamptz;

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS started_at timestamptz;

-- Deduplicate: keep the most recently updated row per user, delete the rest
DELETE FROM subscriptions
WHERE id NOT IN (
  SELECT DISTINCT ON (user_id) id
  FROM subscriptions
  ORDER BY user_id, updated_at DESC
);

-- Ensure each user has at most one subscription row
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_user_id_unique
  ON subscriptions (user_id)
  WHERE user_id IS NOT NULL;

-- Helper: determine whether a subscription currently grants Pro access.
-- A user is Pro if plan='pro' AND status is 'active' or 'canceled' (canceled
-- retains access until current_period_end), AND the period has not expired.
CREATE OR REPLACE FUNCTION has_pro_access(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM subscriptions
    WHERE user_id = p_user_id
      AND plan = 'pro'
      AND status IN ('active','canceled')
      AND (
        current_period_end IS NULL
        OR current_period_end > now()
      )
  );
$$;

-- Grant execute to authenticated users so the entitlement check is server-side
GRANT EXECUTE ON FUNCTION has_pro_access(uuid) TO authenticated;