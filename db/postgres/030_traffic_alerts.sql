-- Traffic alerts: a spike (many visitors in the last 30 minutes) or a drop (the last 24 hours fell below a
-- threshold the 24 hours before reached), sent by email to the workspace's owners and admins, to Slack, or to a
-- signed webhook. See apps/web/lib/alerts. The Slack or webhook URL and the webhook signing secret are sealed
-- with LOGBEAM_SECRETS_KEY (AES-256-GCM), since a Slack URL is itself a credential.
CREATE TABLE IF NOT EXISTS site_alerts (
  id            text PRIMARY KEY,
  site_id       text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('spike', 'drop')),
  threshold     integer NOT NULL CHECK (threshold BETWEEN 1 AND 100000000),
  channel       text NOT NULL CHECK (channel IN ('email', 'slack', 'webhook')),
  -- Sealed URL for slack and webhook, null for email.
  target_sealed text,
  -- What lists show instead of the URL: its host, e.g. hooks.slack.com. Empty for email.
  target_hint   text NOT NULL DEFAULT '',
  -- Sealed signing secret for webhook, null otherwise.
  secret_sealed text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_fired_at timestamptz,
  CHECK ((channel = 'email') = (target_sealed IS NULL)),
  CHECK ((channel = 'webhook') = (secret_sealed IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS site_alerts_site_idx ON site_alerts (site_id, created_at);
