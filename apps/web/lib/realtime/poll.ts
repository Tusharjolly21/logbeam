/** How often the live view refreshes while healthy. */
export const POLL_MS = 5_000;
/**
 * Longest wait between retries. Kept short: the usual failure is the database waking up from idle
 * or restarting, which takes well under a minute, and the view should be live again soon after.
 */
const MAX_BACKOFF_MS = 30_000;

/** Failed polls in a row before the view says "Reconnecting": one slow or dropped request is not an outage. */
export const RECONNECTING_AFTER = 2;

/** Poll delay after `failures` consecutive failed requests: 5s, then 5s, 10s, 20s, then 30s. */
export function nextPollDelay(failures: number): number {
  if (failures <= 0) return POLL_MS;
  return Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** (failures - 1));
}

/**
 * Whether the live view should show "Reconnecting" after `failures` failed polls in a row. A request
 * that is still running is never a failure: the view stays as it is until it answers.
 */
export function isReconnecting(failures: number): boolean {
  return failures >= RECONNECTING_AFTER;
}

/**
 * Whether a snapshot taken at `snapshotNow` is too old to show without fetching a new one first:
 * older than one poll. It happens when the browser shows a page again from its cache (going back
 * from a visitor's page, or a phone restoring a tab), so the view refreshes at once instead of
 * waiting a whole poll with old people on screen.
 */
export function isStale(snapshotNow: string, nowMs: number): boolean {
  const t = Date.parse(snapshotNow);
  return !Number.isFinite(t) || nowMs - t > POLL_MS;
}

/** Ids in `next` that were not in `prev`, so the feed can highlight rows that just arrived. */
export function newIds(prev: readonly { id: string }[], next: readonly { id: string }[]): Set<string> {
  const seen = new Set(prev.map((e) => e.id));
  return new Set(next.filter((e) => !seen.has(e.id)).map((e) => e.id));
}
