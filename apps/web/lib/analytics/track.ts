/**
 * Custom events logbeam.io sends about itself. Each call goes through window.logbeam, queueing it when the script
 * has not loaded yet (the script replays the queue), so callers never wait for it. Where the script is not loaded
 * at all (self-hosted copies, local development), calls just stay in the queue and nothing is sent.
 */

/** Every event and the facts it carries. A goal on a name in logbeam.io's own dashboard shows it as a goal. */
export interface OwnEvents {
  /** An account was created (the sign-up form went through). */
  signup_completed: Record<string, never>;
  /** A plan's checkout button was pressed on the Billing page, before the payment page opens. */
  checkout_opened: { plan: string; interval: "month" | "year" };
  /** The payment provider sent the buyer back after checkout. With the card trial, this is when the trial starts. */
  checkout_completed: Record<string, never>;
}

export type OwnEventName = keyof OwnEvents;

type Queue = ((...args: unknown[]) => void) & { q?: unknown[][] };
export interface TrackTarget {
  logbeam?: Queue;
}

/** Sends one event, or queues it until the script loads. Never throws: analytics must not break a page. */
export function trackOwnEvent<N extends OwnEventName>(name: N, ...[props]: OwnEvents[N] extends Record<string, never> ? [] : [OwnEvents[N]]): void;
export function trackOwnEvent(name: OwnEventName, props?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  sendTo(window as unknown as TrackTarget, name, props);
}

/** The part that touches the queue, separate so it can be tested without a browser. */
export function sendTo(target: TrackTarget, name: OwnEventName, props?: Record<string, unknown>): void {
  try {
    const lb: Queue = (target.logbeam ??= function (...args: unknown[]) {
      (lb.q ??= []).push(args);
    } as Queue);
    if (props) lb("track", name, props);
    else lb("track", name);
  } catch {
    // A broken or blocked script must never take the page down with it.
  }
}

/** The search parameter sign-up adds to the page it sends a new account to, so that page sends signup_completed. */
export const SIGNED_UP_PARAM = "welcome";

/** `path` with the sign-up marker added: "/verify-email" becomes "/verify-email?welcome=1". */
export function withSignedUpMarker(path: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${SIGNED_UP_PARAM}=1`;
}

/** The bit of sessionStorage trackOnce needs. */
export interface OnceStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Sends an event at most once per browser tab, so reloading the page that sent it doesn't count it twice.
 * Without storage (blocked, private mode quirks) it sends anyway: a rare double beats a lost sign-up.
 */
export function trackOnce<N extends OwnEventName>(name: N, store: OnceStore | null, send: (name: N) => void): void {
  const key = `lb_sent:${name}`;
  try {
    if (store?.getItem(key)) return;
    store?.setItem(key, "1");
  } catch {
    // Storage refused: fall through and send.
  }
  send(name);
}
