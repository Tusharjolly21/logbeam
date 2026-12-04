export type CollectionMode = "private" | "product";
export type Consent = "granted" | "required" | "denied";

export interface LogBeamOptions {
  projectKey: string;
  collectionMode?: CollectionMode;
  consent?: Consent;
  respectDoNotTrack?: boolean;
  endpoint?: string;
  /** Injected for tests; defaults to the browser globals. */
  env?: BrowserLike;
}

export interface BrowserLike {
  location: { href: string };
  referrer: string;
  doNotTrack: boolean;
  send(endpoint: string, key: string, body: string): void;
  uuid(): string;
}

interface QueuedEvent {
  event_id: string;
  type: "pageview" | "event";
  name?: string;
  url: string;
  referrer?: string;
  props?: Record<string, unknown>;
}

const NAME_RE = /^[A-Za-z][A-Za-z0-9._:-]{0,99}$/;

export function createLogBeam(opts: LogBeamOptions) {
  const env = opts.env ?? browserEnv();
  const endpoint = opts.endpoint ?? "https://collect.logbeam.io/v1/events";
  let consent: Consent = opts.consent ?? "granted";
  const dnt = (opts.respectDoNotTrack ?? true) && env.doNotTrack;
  let queue: QueuedEvent[] = [];

  const allowed = () => consent === "granted" && !dnt;

  function push(e: QueuedEvent): string | undefined {
    if (!allowed()) return undefined;
    queue.push(e);
    return e.event_id;
  }

  return {
    page(): string | undefined {
      return push({ event_id: env.uuid(), type: "pageview", url: env.location.href, referrer: env.referrer || undefined });
    },
    /** Call after the successful outcome, not on the click. Returns the event id, or undefined if blocked. */
    track(name: string, props?: Record<string, unknown>): string | undefined {
      if (!NAME_RE.test(name) || name === "identify" || name === "page_view") return undefined;
      return push({ event_id: env.uuid(), type: "event", name, url: env.location.href, props });
    },
    setConsent(value: Consent) {
      consent = value;
      if (value === "denied") queue = [];
    },
    /** Sends everything queued right now. */
    flush() {
      if (queue.length === 0) return;
      const events = queue.splice(0, 50);
      env.send(endpoint, opts.projectKey, JSON.stringify({ schema_version: 1, events }));
      if (queue.length) this.flush();
    },
  };
}

function browserEnv(): BrowserLike {
  return {
    location: window.location,
    referrer: document.referrer,
    doNotTrack: navigator.doNotTrack === "1",
    uuid: () => crypto.randomUUID(),
    send(endpoint, key, body) {
      // sendBeacon cannot set headers, so fetch with keepalive carries the project key.
      void fetch(endpoint, { method: "POST", body, keepalive: true, headers: { "content-type": "application/json", "x-logbeam-key": key } });
    },
  };
}
