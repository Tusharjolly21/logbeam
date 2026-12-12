import type { EmailStatus } from "./email-status";

/** Fast while someone is likely switching to their inbox, then slower so a forgotten tab costs little. */
export const FAST_POLL_MS = 3_000;
export const SLOW_POLL_MS = 15_000;
export const FAST_FOR_MS = 10 * 60_000;
export const MAX_BACKOFF_MS = 60_000;

/** How long to wait before the next check, `elapsedMs` after the page opened, after `failures` failed checks in a row. */
export function pollDelay(elapsedMs: number, failures: number): number {
  const base = elapsedMs < FAST_FOR_MS ? FAST_POLL_MS : SLOW_POLL_MS;
  return failures > 0 ? Math.min(MAX_BACKOFF_MS, base * 2 ** failures) : base;
}

export interface WatchDeps {
  /** One check of this session. Null when the network or the server failed: the watcher retries later. */
  check(): Promise<EmailStatus | null>;
  /** Called once, when there is nothing left to wait for. */
  onDone(status: Exclude<EmailStatus, "waiting">): void;
  /** Whether the page is on screen. A hidden tab does not poll; it checks again the moment it is shown. */
  isVisible(): boolean;
  /** Calls `wake` when the page comes back into view, gets focus or goes back online. Returns an unsubscribe. */
  onWake(wake: () => void): () => void;
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(timer: unknown): void;
}

/**
 * Keeps asking whether this session's address is confirmed, and calls `onDone` as soon as it is (or the session
 * is gone). Checks at once on start and whenever the page is shown again, polls only while visible, never runs two
 * checks at the same time, and backs off when checks fail. Returns a stop function.
 */
export function watchEmailConfirmation(deps: WatchDeps): () => void {
  const started = deps.now();
  let timer: unknown;
  let stopped = false;
  let inFlight = false;
  let failures = 0;

  const clear = () => {
    if (timer !== undefined) deps.clearTimer(timer);
    timer = undefined;
  };
  const schedule = () => {
    clear();
    if (!stopped && deps.isVisible()) timer = deps.setTimer(tick, pollDelay(deps.now() - started, failures));
  };
  const finish = (status: Exclude<EmailStatus, "waiting">) => {
    stop();
    deps.onDone(status);
  };

  async function tick(): Promise<void> {
    if (stopped || inFlight) return;
    clear();
    inFlight = true;
    let status: EmailStatus | null = null;
    try {
      status = await deps.check();
    } catch {
      status = null;
    }
    inFlight = false;
    if (stopped) return;
    if (status === "confirmed" || status === "signed-out") return finish(status);
    failures = status === null ? failures + 1 : 0;
    schedule();
  }

  const unsubscribe = deps.onWake(() => {
    if (deps.isVisible()) void tick();
  });
  function stop() {
    if (stopped) return;
    stopped = true;
    clear();
    unsubscribe();
  }

  void tick();
  return stop;
}
