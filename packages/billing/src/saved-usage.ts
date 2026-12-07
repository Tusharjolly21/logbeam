import type { UsageSource } from "./ports";
import type { Queryable } from "./postgres-store";

// Metering periods start at midnight UTC on the 1st, so the UTC date identifies one.
const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Month-to-date event counts saved in Postgres (db/postgres/018_workspace_usage.sql), so the
 * collector can check plan limits with one indexed read instead of counting a month of events in
 * ClickHouse in every Worker isolate. The website saves a fresh count whenever it counts usage:
 * the hourly usage-alerts job for every workspace, and page loads in between.
 */
export interface SavedUsageStore {
  save(workspaceId: string, periodStart: Date, events: number, countedAt: Date): Promise<void>;
  /** The saved count for the month starting at periodStart, or null when none was saved yet. */
  read(workspaceId: string, periodStart: Date): Promise<number | null>;
}

export function createPostgresSavedUsageStore(db: Queryable): SavedUsageStore {
  return {
    // A slower count that finishes after a newer one must not roll the number back.
    async save(workspaceId, periodStart, events, countedAt) {
      await db.query(
        `INSERT INTO workspace_usage (workspace_id, period_start, events, counted_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (workspace_id, period_start) DO UPDATE SET events = EXCLUDED.events, counted_at = EXCLUDED.counted_at
         WHERE workspace_usage.counted_at <= EXCLUDED.counted_at`,
        [workspaceId, day(periodStart), events, countedAt],
      );
    },
    async read(workspaceId, periodStart) {
      const { rows } = await db.query("SELECT events FROM workspace_usage WHERE workspace_id = $1 AND period_start = $2", [workspaceId, day(periodStart)]);
      if (rows.length === 0) return null;
      const n = Number(rows[0]!.events);
      if (!Number.isFinite(n)) throw new Error("workspace_usage holds a non-numeric count");
      return n;
    },
  };
}

/**
 * Wraps the real counter (ClickHouse) so every count is also saved. Saving is best effort: a failed
 * save is reported and the count is still returned, so a page never breaks over it.
 */
export function savingUsage(
  inner: UsageSource,
  store: SavedUsageStore,
  opts: { now?: () => Date; onError?: (err: unknown, workspaceId: string) => void } = {},
): UsageSource {
  const now = opts.now ?? (() => new Date());
  return {
    async countEvents(workspaceId, from, to) {
      const countedAt = now();
      const events = await inner.countEvents(workspaceId, from, to);
      try {
        await store.save(workspaceId, from, events, countedAt);
      } catch (err) {
        opts.onError?.(err, workspaceId);
      }
      return events;
    },
  };
}

/**
 * Reads the saved count instead of counting, for the collector's quota gate. A month with no saved
 * count yet reads as 0, so a new month or a new workspace is never blocked by a missing row.
 */
export function savedUsage(store: SavedUsageStore): UsageSource {
  return {
    async countEvents(workspaceId, from) {
      return (await store.read(workspaceId, from)) ?? 0;
    },
  };
}
