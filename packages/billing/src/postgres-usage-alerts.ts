import type { Queryable } from "./postgres-store";
import type { UsageAlertStore } from "./usage-alerts";

// Metering periods start at midnight UTC on the 1st, so the UTC date identifies one.
const day = (d: Date) => d.toISOString().slice(0, 10);

/** UsageAlertStore for db/postgres/012_usage_alerts.sql, plus the workspace list a full run walks. */
export function createPostgresUsageAlertStore(db: Queryable): UsageAlertStore & { listWorkspaceIds(): Promise<string[]> } {
  return {
    // INSERT ... ON CONFLICT DO NOTHING makes claiming atomic across concurrent checks (cron and page loads).
    async claim(workspaceId, periodStart, threshold) {
      const { rows } = await db.query(
        "INSERT INTO usage_alerts (workspace_id, period_start, threshold) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1 AS claimed",
        [workspaceId, day(periodStart), threshold],
      );
      return rows.length === 1;
    },
    async release(workspaceId, periodStart, threshold) {
      await db.query("DELETE FROM usage_alerts WHERE workspace_id = $1 AND period_start = $2 AND threshold = $3", [workspaceId, day(periodStart), threshold]);
    },
    async listWorkspaceIds() {
      const { rows } = await db.query("SELECT workspace_id FROM subscriptions ORDER BY workspace_id");
      return rows.map((r) => String(r.workspace_id));
    },
  };
}
