import { autoTrack, createLogBeam, trackLinks, type Consent, type DocumentLike, type LogBeam, type LogBeamOptions, type WindowLike } from "./core.js";

export interface InitOptions extends LogBeamOptions {
  /** Record page views automatically: the first one, then one per single-page-app navigation. Default true. */
  autoTrack?: boolean;
  /** Record clicks on links to other sites (`outbound_click`) and on file links (`file_download`), each with its `url`. Default true. */
  trackLinks?: boolean;
  /** Injected for tests; defaults to the browser window. */
  window?: WindowLike;
  /** Injected for tests, with `location`; defaults to the browser document. */
  document?: DocumentLike;
  location?: { host: string };
}

type Call = (lb: LogBeam) => unknown;

/** Calls made before init() are kept, up to this many, and replayed once it runs. */
const MAX_PENDING = 100;

let instance: LogBeam | null = null;
let autoPages = true;
let pending: Call[] = [];

const inBrowser = () => typeof window !== "undefined" && typeof document !== "undefined";

/**
 * Starts LogBeam once per page and returns the instance. Safe to call from server-rendered code
 * (does nothing outside the browser) and more than once (later calls return the first instance,
 * so React Strict Mode and hot reloads do not double-count).
 */
export function init(options: InitOptions): LogBeam | undefined {
  if (instance) return instance;
  if (!options.env && !inBrowser()) return undefined;
  if (!options.projectKey) {
    console.warn("[logbeam] init() needs a projectKey; nothing will be sent.");
    return undefined;
  }
  const lb = createLogBeam(options);
  instance = lb;
  autoPages = options.autoTrack ?? true;
  if (autoPages) autoTrack(lb, options.window);
  if (options.trackLinks ?? true) {
    const doc = options.document ?? (inBrowser() ? (document as unknown as DocumentLike) : null);
    if (doc) trackLinks(lb, doc, options.location ?? window.location);
  }
  const queued = pending;
  pending = [];
  for (const run of queued) run(lb);
  return lb;
}

/** Runs now when started; before init() it is queued in the browser and dropped on the server, so requests never share state. */
function call<T>(run: (lb: LogBeam) => T): T | undefined {
  if (instance) return run(instance);
  if (inBrowser() && pending.length < MAX_PENDING) pending.push(run);
  return undefined;
}

/** Records a custom event. Call it after the outcome (the signup succeeded), not on the click. Returns the event id once started. */
export const track = (name: string, props?: Record<string, unknown>): string | undefined => call((lb) => lb.track(name, props));

/** Product mode only: links this browser to your own user id. Never pass emails or names. */
export const identify = (userId: string, traits?: Record<string, unknown>): string | undefined => call((lb) => lb.identify(userId, traits));

/** Records a page view for the current URL. Only needed with `autoTrack: false`. */
export const page = (): string | undefined => call((lb) => lb.page());

/** Forgets the stored ids, for example on sign-out. */
export const reset = (): void => void call((lb) => lb.reset());

/** Updates consent. On "granted" the current page is counted (with automatic page views on). */
export const setConsent = (value: Consent): void =>
  void call((lb) => {
    lb.setConsent(value);
    if (value === "granted" && autoPages) lb.page();
  });

/** Sends everything queued right now. */
export const flush = (): void => void call((lb) => lb.flush());

/** Product mode only: the visitor's anonymous id, to send to your server with an order. Undefined before init(). */
export const visitorId = (): string | undefined => instance?.visitorId();

/** The instance init() created, if any. */
export const getLogBeam = (): LogBeam | undefined => instance ?? undefined;

/** Test hook: forgets the instance and the queue. Not exported from the package. */
export function resetForTests(): void {
  instance = null;
  autoPages = true;
  pending = [];
}
