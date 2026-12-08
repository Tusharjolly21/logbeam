-- Plan changes on a running subscription (upgrade now, downgrade at renewal) and cancel at period end.
-- Both are written only from provider webhooks, like the rest of the row.
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false;
-- A downgrade the provider applies at the next renewal. All three are set together or not at all.
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS scheduled_plan_id text;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS scheduled_interval text;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS scheduled_change_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_scheduled_change_check') THEN
    ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_scheduled_change_check CHECK (
      (scheduled_plan_id IS NULL AND scheduled_interval IS NULL AND scheduled_change_at IS NULL)
      OR (scheduled_plan_id IS NOT NULL AND scheduled_interval IN ('month', 'year') AND scheduled_change_at IS NOT NULL)
    );
  END IF;
END $$;
