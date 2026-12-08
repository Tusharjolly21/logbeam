import { EVENT_NAME_RE, RESERVED_EVENT_NAMES, validateProps, type Validation } from "./event";
import { stableUuid } from "./ids";

/**
 * A custom event sent by a site's own server (POST /v1/server-events), for things the browser never sees:
 * a subscription renewed, an export finished, a webhook arrived. Product mode only, so it can join the
 * visitor's journey through the browser's anonymous id.
 */
export interface IncomingServerEvent {
  /** Same rules as browser custom events: a letter, then letters, digits, `.`, `_`, `:` or `-`. */
  name: string;
  /**
   * Your own id for this occurrence (an order id, a job id). Sending the same id again is a retry and is
   * stored once. Without it every request is a new event.
   */
  event_id?: string;
  /** The browser's anonymous id, which ties the event to the visits before it. */
  anonymous_id?: string;
  /** Your user id. Needed when there is no anonymous id. */
  user_id?: string;
  /** ISO 8601 time it happened, for events sent late. Defaults to when the request arrives. */
  occurred_at?: string;
  /** The page it relates to, if any. Only its host and path are kept, like browser events. */
  url?: string;
  props?: Record<string, unknown>;
}

export const SERVER_EVENT_LIMITS = {
  maxEventsPerBatch: 100,
  maxIdLength: 128,
  /** Late events are fine for a while (a queue that was down), not as a history import. */
  maxBackfillDays: 7,
  maxFutureMs: 5 * 60_000,
  maxEventBytes: 16 * 1024,
} as const;

const ID_FIELDS = ["event_id", "anonymous_id", "user_id"] as const;

export function validateServerEvent(input: unknown, now: Date): Validation<IncomingServerEvent> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { ok: false, error: "event must be an object" };
  const e = input as Record<string, unknown>;
  if (typeof e.name !== "string" || !EVENT_NAME_RE.test(e.name)) return { ok: false, error: "name must start with a letter and use only letters, digits, . _ : -" };
  if (RESERVED_EVENT_NAMES.includes(e.name)) return { ok: false, error: `"${e.name}" is reserved` };
  for (const key of ID_FIELDS) {
    const v = e[key];
    if (v !== undefined && (typeof v !== "string" || v.length === 0 || v.length > SERVER_EVENT_LIMITS.maxIdLength)) return { ok: false, error: `invalid ${key}` };
  }
  if (e.anonymous_id === undefined && e.user_id === undefined) return { ok: false, error: "send anonymous_id or user_id, so the event belongs to someone" };
  if (e.occurred_at !== undefined) {
    const t = typeof e.occurred_at === "string" ? Date.parse(e.occurred_at) : NaN;
    if (Number.isNaN(t)) return { ok: false, error: "occurred_at must be an ISO 8601 time" };
    if (t > now.getTime() + SERVER_EVENT_LIMITS.maxFutureMs) return { ok: false, error: "occurred_at is in the future" };
    if (t < now.getTime() - SERVER_EVENT_LIMITS.maxBackfillDays * 86_400_000) return { ok: false, error: `occurred_at is more than ${SERVER_EVENT_LIMITS.maxBackfillDays} days ago` };
  }
  if (e.url !== undefined) {
    if (typeof e.url !== "string" || e.url.length > 2048 || !URL.canParse(e.url) || !/^https?:$/.test(new URL(e.url).protocol)) return { ok: false, error: "url must be an http(s) URL" };
  }
  if (e.props !== undefined) {
    if (typeof e.props !== "object" || e.props === null || Array.isArray(e.props)) return { ok: false, error: "props must be an object" };
    const err = validateProps(e.props as Record<string, unknown>);
    if (err) return { ok: false, error: `props: ${err}` };
  }
  if (JSON.stringify(e).length > SERVER_EVENT_LIMITS.maxEventBytes) return { ok: false, error: "event too large" };
  const { name, event_id, anonymous_id, user_id, occurred_at, url, props } = e as unknown as IncomingServerEvent;
  // Rebuilt field by field, so unknown keys never reach storage.
  return { ok: true, value: { name, event_id, anonymous_id, user_id, occurred_at, url, props } };
}

export function validateServerEventBatch(input: unknown, now: Date): Validation<{ events: IncomingServerEvent[] }> {
  if (typeof input !== "object" || input === null) return { ok: false, error: "body must be an object" };
  const b = input as Record<string, unknown>;
  if (!Array.isArray(b.events) || b.events.length === 0) return { ok: false, error: "events must be a non-empty array" };
  if (b.events.length > SERVER_EVENT_LIMITS.maxEventsPerBatch) return { ok: false, error: `at most ${SERVER_EVENT_LIMITS.maxEventsPerBatch} events per request` };
  const events: IncomingServerEvent[] = [];
  for (const [i, raw] of b.events.entries()) {
    const r = validateServerEvent(raw, now);
    if (!r.ok) return { ok: false, error: `events[${i}]: ${r.error}` };
    events.push(r.value);
  }
  return { ok: true, value: { events } };
}

/** Stable for a caller's event_id (retries count once), random otherwise. Scoped by site and name. */
export function serverEventId(siteId: string, e: Pick<IncomingServerEvent, "name" | "event_id">): Promise<string> {
  return e.event_id === undefined ? Promise.resolve(crypto.randomUUID()) : stableUuid(["server-event", siteId, e.name, e.event_id]);
}

/**
 * The visitor an event counts for: the browser's anonymous id when sent, else one stable id per user, so
 * user-only events from one person count as one visitor (separate from their browser visits).
 */
export const serverEventVisitor = (e: Pick<IncomingServerEvent, "anonymous_id" | "user_id">): string =>
  e.anonymous_id ?? `user:${e.user_id}`;
