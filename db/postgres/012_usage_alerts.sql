-- Quota emails already sent (packages/billing usage-alerts.ts): one row per workspace, metering month and threshold.
CREATE TABLE IF NOT EXISTS usage_alerts (
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  threshold    smallint NOT NULL CHECK (threshold IN (80, 100)),
  sent_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, period_start, threshold)
);
