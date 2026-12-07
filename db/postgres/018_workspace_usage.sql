-- Month-to-date billable events per workspace (packages/billing saved-usage.ts). The website saves a
-- fresh ClickHouse count every hour and on page loads; the collector reads it to enforce the plan's
-- hard cap without querying ClickHouse. period_start is the 1st of the UTC month.
CREATE TABLE IF NOT EXISTS workspace_usage (
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  events       bigint NOT NULL CHECK (events >= 0),
  counted_at   timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, period_start)
);
