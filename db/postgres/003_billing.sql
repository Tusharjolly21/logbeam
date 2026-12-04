-- One row per workspace: its current trial or paid subscription. Created at trial start or first checkout,
-- never assumed at sign-up. Provider-neutral; Dodo is the only provider today.
CREATE TABLE IF NOT EXISTS subscriptions (
  workspace_id             text PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  plan_id                  text NOT NULL,
  billing_interval         text NOT NULL CHECK (billing_interval IN ('month', 'year')),
  status                   text NOT NULL CHECK (status IN ('trialing', 'active', 'past_due', 'on_hold', 'cancelled', 'expired')),
  provider                 text,
  provider_subscription_id text,
  provider_customer_id     text,
  trial_ends_at            timestamptz,
  current_period_end       timestamptz,
  -- Time of the provider event that produced this state; older webhooks never overwrite newer state.
  last_event_at            timestamptz NOT NULL,
  updated_at               timestamptz NOT NULL DEFAULT now(),
  CHECK ((provider IS NULL) = (provider_subscription_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_provider_idx ON subscriptions (provider, provider_subscription_id) WHERE provider IS NOT NULL;

-- Webhook deliveries already handled, keyed by the provider's event id (Dodo: webhook-id header).
CREATE TABLE IF NOT EXISTS billing_events (
  provider    text NOT NULL,
  event_id    text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, event_id)
);
