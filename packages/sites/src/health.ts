import type { Queryable } from "./postgres-store";
import type { KvNamespace } from "./shared-settings";

/**
 * What the collector notices about a site's tag, so the site never stops being counted without its owner knowing
 * (apps/web/lib/site-health turns these into dashboard notices and emails).
 *
 * Refusals: the collector answered 4xx to a request that named this site. Rate limiting and plan limits are not
 * here: the first is per visitor, the second has its own notices and emails.
 * ids_missing / ids_present: a Product mode site's tag did or did not send visitor ids (data-mode="product").
 */
export const REFUSAL_SIGNALS = [
  "origin_not_allowed",
  "url_origin_mismatch",
  "invalid_json",
  "invalid_batch",
  "payload_too_large",
] as const;
export type RefusalSignal = (typeof REFUSAL_SIGNALS)[number];
export const SITE_SIGNALS = [...REFUSAL_SIGNALS, "ids_missing", "ids_present"] as const;
export type SiteSignal = (typeof SITE_SIGNALS)[number];

export const isRefusalSignal = (s: string): s is RefusalSignal => (REFUSAL_SIGNALS as readonly string[]).includes(s);

export interface SiteSignalRecord {
  siteId: string;
  signal: SiteSignal;
  /** For origin_not_allowed: the refused origin. Empty otherwise. */
  detail: string;
  /** Start of the current streak: a signal back after STREAK_GAP_MS without it starts a new one. */
  firstSeenAt: Date;
  lastSeenAt: Date;
  /** Recorded sightings (at most one per collector instance every few minutes), not requests. */
  seen: number;
}

/** A signal that comes back after this long without it starts a new streak. */
export const STREAK_GAP_MS = 24 * 3_600_000;
export const MAX_SIGNAL_DETAIL = 200;

/** Persistence port. Postgres in production (db/postgres/034_site_health.sql), memory in tests and demo mode. */
export interface SiteSignalStore {
  /** Upserts one sighting. */
  record(siteId: string, signal: SiteSignal, detail: string, at: Date): Promise<void>;
  /** One site's signals, any age. */
  list(siteId: string): Promise<SiteSignalRecord[]>;
  /** Every site's signals last seen at or after `since`, for the checking job. */
  listSince(since: Date): Promise<SiteSignalRecord[]>;
}

/**
 * An origin as shown to the owner ("https://www.example.com"), or "" when the header is not a plain http(s) origin.
 * The header is whatever the sender wrote, so only a parsed, length-checked origin is ever stored or displayed.
 */
export function cleanOrigin(origin: string | null | undefined): string {
  if (!origin || origin.length > MAX_SIGNAL_DETAIL) return "";
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    return u.origin === origin ? u.origin : "";
  } catch {
    return "";
  }
}

const SIGNAL_COLS = "site_id, signal, detail, first_seen_at, last_seen_at, seen";
const toRecord = (r: Record<string, any>): SiteSignalRecord => ({
  siteId: r.site_id,
  signal: r.signal,
  detail: r.detail,
  firstSeenAt: new Date(r.first_seen_at),
  lastSeenAt: new Date(r.last_seen_at),
  seen: Number(r.seen),
});

/** Postgres adapter for site_signals (db/postgres/034_site_health.sql). */
export function createPostgresSiteSignalStore(db: Queryable): SiteSignalStore {
  return {
    async record(siteId, signal, detail, at) {
      // One statement, so concurrent collectors never lose a streak start. A sighting older than the stored one
      // (a slow instance) never moves last_seen_at back.
      await db.query(
        `INSERT INTO site_signals (site_id, signal, detail, first_seen_at, last_seen_at)
         VALUES ($1, $2, $3, $4, $4)
         ON CONFLICT (site_id, signal) DO UPDATE SET
           first_seen_at = CASE WHEN site_signals.last_seen_at < $4::timestamptz - make_interval(secs => $5)
                                THEN $4 ELSE site_signals.first_seen_at END,
           last_seen_at  = GREATEST(site_signals.last_seen_at, $4),
           detail        = CASE WHEN $3 <> '' THEN $3 ELSE site_signals.detail END,
           seen          = site_signals.seen + 1`,
        [siteId, signal, detail.slice(0, MAX_SIGNAL_DETAIL), at, STREAK_GAP_MS / 1000],
      );
    },
    async list(siteId) {
      const { rows } = await db.query(`SELECT ${SIGNAL_COLS} FROM site_signals WHERE site_id = $1 ORDER BY last_seen_at DESC`, [siteId]);
      return rows.map(toRecord);
    },
    async listSince(since) {
      const { rows } = await db.query(`SELECT ${SIGNAL_COLS} FROM site_signals WHERE last_seen_at >= $1 ORDER BY site_id, last_seen_at DESC`, [since]);
      return rows.map(toRecord);
    },
  };
}

/** In-memory SiteSignalStore for tests and demo mode, with the same streak rules as Postgres. */
export function createMemorySiteSignalStore(): SiteSignalStore & { all(): SiteSignalRecord[] } {
  const rows = new Map<string, SiteSignalRecord>();
  const copy = (r: SiteSignalRecord) => ({ ...r, firstSeenAt: new Date(r.firstSeenAt), lastSeenAt: new Date(r.lastSeenAt) });
  const newestFirst = (a: SiteSignalRecord, b: SiteSignalRecord) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime();
  return {
    async record(siteId, signal, detail, at) {
      const key = `${siteId}\u0000${signal}`;
      const old = rows.get(key);
      const d = detail.slice(0, MAX_SIGNAL_DETAIL);
      if (!old) {
        rows.set(key, { siteId, signal, detail: d, firstSeenAt: at, lastSeenAt: at, seen: 1 });
        return;
      }
      const newStreak = old.lastSeenAt.getTime() < at.getTime() - STREAK_GAP_MS;
      rows.set(key, {
        ...old,
        detail: d || old.detail,
        firstSeenAt: newStreak ? at : old.firstSeenAt,
        lastSeenAt: at > old.lastSeenAt ? at : old.lastSeenAt,
        seen: old.seen + 1,
      });
    },
    async list(siteId) {
      return [...rows.values()].filter((r) => r.siteId === siteId).sort(newestFirst).map(copy);
    },
    async listSince(since) {
      return [...rows.values()].filter((r) => r.lastSeenAt >= since).sort(newestFirst).map(copy);
    },
    all: () => [...rows.values()].map(copy),
  };
}

/** Remembers for a while, across collector instances, that a signal was written (Cloudflare KV in production). */
export interface SharedMarks {
  has(key: string): Promise<boolean>;
  /** Sets the mark, or replaces it when there is one, to last `ttlMs` from now. */
  set(key: string, ttlMs: number): Promise<void>;
}

export function createKvMarks(kv: KvNamespace): SharedMarks {
  const PREFIX = "mark:";
  return {
    has: async (key) => (await kv.get(PREFIX + key)) !== null,
    // KV keeps nothing for under a minute.
    set: (key, ttlMs) => kv.put(PREFIX + key, "1", { expirationTtl: Math.max(60, Math.ceil(ttlMs / 1000)) }),
  };
}

/** Refusals count as current for an hour (REFUSAL_FRESH_MS in apps/web/lib/site-health), so they repeat within that. */
export const SIGNAL_INTERVAL_MS = 30 * 60_000;
/**
 * Whether a Product mode tag sends visitor ids only matters by which of the two answers came last, within a week, so
 * the same answer again is rarely news.
 */
export const SAME_IDS_ANSWER_MS = 12 * 3_600_000;

const opposite = (signal: SiteSignal): SiteSignal | null =>
  signal === "ids_missing" ? "ids_present" : signal === "ids_present" ? "ids_missing" : null;

export interface SignalRecorderOptions {
  /** At most one write per site and signal per this many ms, per recorder (each collector instance has one). */
  intervalMs?: number;
  /** Makes that hold across every instance, and lets an unchanged ids answer rest for SAME_IDS_ANSWER_MS. */
  shared?: SharedMarks;
  now?: () => Date;
  onError?: (err: unknown) => void;
  /** Bounds the memory of what was written recently. */
  maxKeys?: number;
}

export type SignalRecorder = (siteId: string, signal: SiteSignal, detail?: string) => Promise<void>;

/**
 * The collector's side: notes a signal without ever slowing down or failing the request it came from. Writes are
 * throttled per site and signal (a busy site costs a few small writes a day, not one per visit), because each one wakes
 * a sleeping database. A failed write is logged and tried again after the same interval, so an outage never adds a
 * failing query to every request.
 */
export function createSignalRecorder(store: Pick<SiteSignalStore, "record">, opts: SignalRecorderOptions = {}): SignalRecorder {
  const interval = opts.intervalMs ?? SIGNAL_INTERVAL_MS;
  const now = opts.now ?? (() => new Date());
  const maxKeys = opts.maxKeys ?? 10_000;
  const lastWrite = new Map<string, number>();

  /** Whether another instance wrote this signal recently. Marks it as written when not. */
  async function takenElsewhere(marks: SharedMarks, siteId: string, signal: SiteSignal): Promise<boolean> {
    const key = `${siteId}:${signal}`;
    if (await marks.has(key)) return true;
    const other = opposite(signal);
    await marks.set(key, other ? SAME_IDS_ANSWER_MS : interval);
    // The answer changed, so changing back (the owner fixed the tag) is news again, though not for every visit of a
    // site where some send ids and some do not.
    if (other && (await marks.has(`${siteId}:${other}`))) await marks.set(`${siteId}:${other}`, interval);
    return false;
  }

  return async (siteId, signal, detail = "") => {
    const at = now();
    const key = `${siteId}\u0000${signal}`;
    const last = lastWrite.get(key);
    if (last !== undefined && at.getTime() - last < interval) return;
    if (lastWrite.size >= maxKeys) lastWrite.clear();
    lastWrite.set(key, at.getTime());
    try {
      if (opts.shared && (await takenElsewhere(opts.shared, siteId, signal))) return;
    } catch (err) {
      opts.onError?.(err); // Each instance still keeps to its own interval.
    }
    try {
      await store.record(siteId, signal, detail, at);
    } catch (err) {
      opts.onError?.(err);
    }
  };
}
