export type CollectionMode = "private" | "product";
export type Consent = "granted" | "required" | "denied";

export interface LogBeamOptions {
  projectKey: string;
  /** Must match the site's mode in LogBeam. Private sends no ids; product keeps ids in localStorage. */
  collectionMode?: CollectionMode;
  consent?: Consent;
  respectDoNotTrack?: boolean;
  endpoint?: string;
  /** Milliseconds to wait before sending queued events. */
  flushDelay?: number;
  /** Injected for tests; defaults to the browser globals. */
  env?: BrowserLike;
}

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export interface BrowserLike {
  location: { href: string };
  referrer: string;
  doNotTrack: boolean;
  /** `unloading` is true when the page is being hidden or closed. */
  send(url: string, body: string, unloading: boolean): void;
  uuid(): string;
  now(): number;
  storage: KeyValueStore | null;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  /**
   * While the browser is only preparing the page in the background (Chrome prerenders pages it
   * guesses you will open next, from the address bar, bookmarks or the new tab page): returns true
   * and calls `fn` once the visitor actually opens it. Otherwise returns false. Left out, nothing waits.
   */
  waitUntilShown?(fn: () => void): boolean;
}

interface QueuedEvent {
  event_id: string;
  type: "pageview" | "event" | "identify";
  name?: string;
  url: string;
  referrer?: string;
  props?: Record<string, unknown>;
  anonymous_id?: string;
  session_id?: string;
  user_id?: string;
}

const NAME_RE = /^[A-Za-z][A-Za-z0-9._:-]{0,99}$/;
const MAX_BATCH = 50;
/** A product-mode session ends after 30 minutes without events. */
export const SESSION_IDLE_MS = 30 * 60 * 1000;
/** Product mode only: the browser's random visitor id and its current session, in the site's localStorage. */
export const K_ANON = "lb_aid";
export const K_SESSION = "lb_sid";
const K_USER = "lb_uid";
/**
 * Set in a browser whose visits its site owner does not want counted, on any network: opening any page of the site
 * with #logbeam=ignore in its address sets it, #logbeam=count clears it. LogBeam's Excluded traffic settings hand
 * out the link. It lives in the site's own localStorage, so a private window or cleared site data counts again.
 */
export const K_IGNORE = "lb_ignore";

/** Drops the #fragment so hash changes never count as page views. */
function withoutHash(href: string): string {
  return href.split("#")[0]!;
}

export function createLogBeam(opts: LogBeamOptions) {
  const env = opts.env ?? browserEnv();
  const endpoint = opts.endpoint ?? "https://collect.logbeam.io/v1/events";
  const sendUrl = `${endpoint}${endpoint.includes("?") ? "&" : "?"}key=${encodeURIComponent(opts.projectKey)}`;
  const product = opts.collectionMode === "product";
  const flushDelay = opts.flushDelay ?? 1000;
  let consent: Consent = opts.consent ?? "granted";
  const dnt = (opts.respectDoNotTrack ?? true) && env.doNotTrack;
  let ignored = false;
  try {
    const flag = /logbeam=(ignore|count)/.exec(env.location.href);
    if (flag) env.storage?.set(K_IGNORE, flag[1]!);
    ignored = env.storage?.get(K_IGNORE) === "ignore";
  } catch {
    // Storage that throws (full, or blocked after load) never stops the tracker: the browser just counts.
  }
  let queue: QueuedEvent[] = [];
  let timer: unknown = null;
  let lastPageUrl: string | null = null;
  let firstPage = true;

  const allowed = () => consent === "granted" && !dnt && !ignored;
  // In-memory fallback when localStorage is blocked: ids then last for this page load only.
  const mem = new Map<string, string>();
  const fallback: KeyValueStore = { get: (k) => mem.get(k) ?? null, set: (k, v) => void mem.set(k, v), remove: (k) => void mem.delete(k) };
  // Product-mode ids are only kept once consent is granted.
  const store = () => (product && allowed() ? (env.storage ?? fallback) : null);

  function anonymousId(): string {
    const s = store();
    let id = s?.get(K_ANON);
    if (!id) {
      id = env.uuid();
      s?.set(K_ANON, id);
    }
    return id;
  }

  function sessionId(): string {
    const s = store();
    const now = env.now();
    const raw = s?.get(K_SESSION);
    const [id, last] = raw ? raw.split(":") : [];
    const fresh = id && last && now - Number(last) < SESSION_IDLE_MS ? id : env.uuid();
    s?.set(K_SESSION, `${fresh}:${now}`);
    return fresh;
  }

  function schedule() {
    if (timer !== null) return;
    timer = env.setTimer(() => {
      timer = null;
      api.flush();
    }, flushDelay);
  }

  function push(fields: Omit<QueuedEvent, "event_id">): string | undefined {
    if (!allowed()) return undefined;
    const e: QueuedEvent = { event_id: env.uuid(), ...fields };
    if (product) {
      e.anonymous_id = anonymousId();
      e.session_id = sessionId();
      const user = store()?.get(K_USER);
      if (user && !e.user_id) e.user_id = user;
    }
    queue.push(e);
    if (queue.length >= MAX_BATCH) api.flush();
    else schedule();
    return e.event_id;
  }

  const api = {
    /** Records a page view for the current URL. Repeats of the same URL (ignoring #hash) are skipped. */
    page(): string | undefined {
      const url = withoutHash(env.location.href);
      if (url === lastPageUrl) return undefined;
      const id = push({ type: "pageview", url, referrer: (firstPage && env.referrer) || undefined });
      if (id) {
        lastPageUrl = url;
        firstPage = false;
      }
      return id;
    },
    /** Call after the successful outcome, not on the click. Returns the event id, or undefined if blocked. */
    track(name: string, props?: Record<string, unknown>): string | undefined {
      if (!NAME_RE.test(name) || name === "identify" || name === "page_view") return undefined;
      return push({ type: "event", name, url: withoutHash(env.location.href), props });
    },
    /**
     * Product mode only: links this browser to your own user id (no emails or names). `props` are
     * facts about that user, such as their plan; a later identify overwrites the keys it sends.
     */
    identify(userId: string, props?: Record<string, unknown>): string | undefined {
      if (!product || !userId || userId.length > 128) return undefined;
      const id = push({ type: "identify", url: withoutHash(env.location.href), user_id: userId, props });
      if (id) store()?.set(K_USER, userId);
      return id;
    },
    /**
     * Product mode only: this browser's anonymous id, to hand to your server with an order so the
     * payment is tied to the visits before it. Undefined in Private mode or without consent.
     */
    visitorId(): string | undefined {
      return product && allowed() ? anonymousId() : undefined;
    },
    /** Forgets the stored ids, for example on sign-out. */
    reset() {
      for (const k of [K_ANON, K_SESSION, K_USER]) {
        env.storage?.remove(k);
        mem.delete(k);
      }
    },
    setConsent(value: Consent) {
      consent = value;
      if (value === "denied") {
        queue = [];
        api.reset();
      }
    },
    /**
     * Sends everything queued right now. On a prerendered page nothing leaves until the visitor
     * opens it, so a page the browser only guessed at is never counted.
     */
    flush(unloading = false) {
      if (timer !== null) {
        env.clearTimer(timer);
        timer = null;
      }
      // Each held flush adds one listener; the first to run sends everything.
      if (env.waitUntilShown?.(() => api.flush())) return;
      while (queue.length) {
        const events = queue.splice(0, MAX_BATCH);
        env.send(sendUrl, JSON.stringify({ schema_version: 1, events }), unloading);
      }
    },
  };
  return api;
}

export type LogBeam = ReturnType<typeof createLogBeam>;

export interface WindowLike {
  history: { pushState(...args: any[]): void; replaceState(...args: any[]): void };
  addEventListener(type: string, fn: () => void): void;
  document: { visibilityState: string; addEventListener(type: string, fn: () => void): void };
}

/**
 * Records the first page view, then one per single-page-app navigation
 * (history.pushState, replaceState and back/forward). Flushes when the page is hidden.
 */
export function autoTrack(lb: LogBeam, win: WindowLike = window as unknown as WindowLike) {
  const onChange = () => lb.page();
  for (const method of ["pushState", "replaceState"] as const) {
    const original = win.history[method];
    win.history[method] = function (this: unknown, ...args: any[]) {
      const result = original.apply(this, args);
      onChange();
      return result;
    };
  }
  win.addEventListener("popstate", onChange);
  win.document.addEventListener("visibilitychange", () => {
    if (win.document.visibilityState === "hidden") lb.flush(true);
  });
  win.addEventListener("pagehide", () => lb.flush(true));
  onChange();
}

/** Link paths that count as a file download, by extension. */
const DOWNLOAD_RE = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|zip|rar|7z|gz|dmg|exe|msi|pkg|apk|iso|epub|mp[34]|mov|wav)$/i;

/**
 * The event a click on a link records, as [name, url], or undefined: `file_download` for a file (by
 * extension, or a `download` attribute), else `outbound_click` for a link to another host. The url
 * keeps no query string or fragment, since those can carry tokens. Only http(s) links count.
 */
export function linkEvent(href: string, pageHost: string, download = false): ["file_download" | "outbound_click", string] | undefined {
  try {
    const u = new URL(href);
    const url = u.origin + u.pathname;
    if (/^https?:$/.test(u.protocol)) return download || DOWNLOAD_RE.test(u.pathname) ? ["file_download", url] : u.host != pageHost ? ["outbound_click", url] : undefined;
  } catch {
    // Not a URL: nothing to record.
  }
}

export interface DocumentLike {
  addEventListener(type: string, fn: (e: { button?: number; target: unknown }) => void, capture?: boolean): void;
}

interface AnchorLike {
  href: string;
  hasAttribute(name: string): boolean;
}

/**
 * Records clicks on links to other sites and on file links (see linkEvent), with the link as the
 * `url` property, and sends them at once, since the click may leave the page. Middle clicks count;
 * right clicks (button 2, which only open a menu) do not.
 */
export function trackLinks(lb: LogBeam, doc: DocumentLike = document as unknown as DocumentLike, location: { host: string } = window.location) {
  const onClick = (e: { button?: number; target: unknown }) => {
    const a = !(e.button! > 1) && (e.target as { closest?(s: string): AnchorLike | null } | null)?.closest?.("a[href]");
    const event = a && linkEvent(a.href, location.host, a.hasAttribute("download"));
    if (event && lb.track(event[0], { url: event[1] })) lb.flush(true);
  };
  for (const type of ["click", "auxclick"]) doc.addEventListener(type, onClick, true);
}

/** The real browser behind the tracker. Exported so an app can wrap it, for example to clean ids out of page addresses. */
export function browserEnv(): BrowserLike {
  let storage: KeyValueStore | null = null;
  try {
    const ls = window.localStorage;
    storage = { get: (k) => ls.getItem(k), set: (k, v) => ls.setItem(k, v), remove: (k) => ls.removeItem(k) };
  } catch {
    // Storage blocked: product mode falls back to per-page ids.
  }
  return {
    location: window.location,
    get referrer() {
      return document.referrer;
    },
    doNotTrack: navigator.doNotTrack === "1",
    uuid: () =>
      crypto.randomUUID
        ? crypto.randomUUID()
        : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
            (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (+c / 4)))).toString(16),
          ),
    now: () => Date.now(),
    storage,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as number),
    // prerenderingchange fires once, when the visitor opens the page.
    waitUntilShown: (fn) => !!(document as { prerendering?: boolean }).prerendering && (document.addEventListener("prerenderingchange", fn), true),
    send(url, body, unloading) {
      // A string body is sent as text/plain, a "simple" CORS request: no preflight. The key travels in the query string.
      if (unloading && navigator.sendBeacon && navigator.sendBeacon(url, body)) return;
      void fetch(url, { method: "POST", body, keepalive: body.length < 60000 }).catch(() => {});
    },
  };
}
