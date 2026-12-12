/**
 * Custom events logbeam.io sends about itself, through the tracker OwnTracker starts. A call made before it has
 * started is queued (up to MAX_PENDING) and sent once it does. Where it never starts (self-hosted copies, local
 * development), calls stay in that small queue and nothing is sent.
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

/** The part of the tracker events go through. */
export interface EventSink {
  track(name: string, props?: Record<string, unknown>): unknown;
}

type Pending = [OwnEventName, Record<string, unknown> | undefined];
const MAX_PENDING = 100;
let sink: EventSink | null = null;
let pending: Pending[] = [];

/** Called once by OwnTracker when the tracker has started: sends what was queued, then everything goes straight through. */
export function attachOwnTracker(target: EventSink): void {
  sink = target;
  const queued = pending;
  pending = [];
  for (const [name, props] of queued) sendWith(target, name, props);
}

/** Sends one event, or queues it until the tracker starts. */
export function trackOwnEvent<N extends OwnEventName>(name: N, ...[props]: OwnEvents[N] extends Record<string, never> ? [] : [OwnEvents[N]]): void;
export function trackOwnEvent(name: OwnEventName, props?: Record<string, unknown>): void {
  if (sink) sendWith(sink, name, props);
  else if (typeof window !== "undefined" && pending.length < MAX_PENDING) pending.push([name, props]);
}

/** Never throws: analytics must not break a page. */
function sendWith(target: EventSink, name: OwnEventName, props?: Record<string, unknown>): void {
  try {
    if (props) target.track(name, props);
    else target.track(name);
  } catch {
    // A broken tracker must never take the page down with it.
  }
}

/** Test hook: forgets the tracker and the queue. */
export function resetOwnTrackerForTests(): void {
  sink = null;
  pending = [];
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
