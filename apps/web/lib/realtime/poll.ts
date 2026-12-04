/** How often the live view refreshes while healthy. */
export const POLL_MS = 5_000;
const MAX_BACKOFF_MS = 60_000;

/** Poll delay after `failures` consecutive failed requests: 5s, 10s, 20s, 40s, then 60s. */
export function nextPollDelay(failures: number): number {
  return Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** Math.max(0, failures));
}

/** Ids in `next` that were not in `prev`, so the feed can highlight rows that just arrived. */
export function newIds(prev: readonly { id: string }[], next: readonly { id: string }[]): Set<string> {
  const seen = new Set(prev.map((e) => e.id));
  return new Set(next.filter((e) => !seen.has(e.id)).map((e) => e.id));
}
