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
 * Whether the live view should show "Reconnecting" after `failures` failed polls in a row. With no
 * data on screen yet there is nothing live to keep showing, so the first failure already counts.
 */
export function isReconnecting(failures: number, hasData: boolean): boolean {
  return failures >= (hasData ? RECONNECTING_AFTER : 1);
}

/** Ids in `next` that were not in `prev`, so the feed can highlight rows that just arrived. */
export function newIds(prev: readonly { id: string }[], next: readonly { id: string }[]): Set<string> {
  const seen = new Set(prev.map((e) => e.id));
  return new Set(next.filter((e) => !seen.has(e.id)).map((e) => e.id));
}
