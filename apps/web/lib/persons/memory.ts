import type { StoredEvent } from "../stats/memory";
import { parseProps } from "../stats/props";
import type { Person, PersonEvent, PersonListOptions, PersonStore, PersonSummary } from "./types";

interface Alias {
  visitorId: string;
  personId: string;
  /** ts of the event that set personId: the earliest event of this anonymous id that carried a user id. */
  firstMs: number;
  lastMs: number;
}

const iso = (ms: number) => new Date(ms).toISOString();

/** The raw JSON text of each top-level trait, as ClickHouse's JSONExtractKeysAndValuesRaw gives it. */
function rawTraits(props: string): [string, string][] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(props);
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return [];
  return Object.entries(parsed).map(([k, v]) => [k, JSON.stringify(v)]);
}

function parseTrait(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/** Payment rows carry the provider's customer id as user_id, which is not the site's user (008_persons_without_payments.sql). */
const PAYMENT_TYPES: ReadonlySet<string> = new Set(["purchase", "refund"]);

/** Reads people from an in-memory event list with the same rules as the ClickHouse store. For tests and demo mode. */
export class MemoryPersons implements PersonStore {
  constructor(private readonly events_: readonly StoredEvent[]) {}

  private aliases(siteId: string): Alias[] {
    const by = new Map<string, Alias>();
    for (const e of this.events_) {
      if (e.site_id !== siteId || !e.user_id || !e.visitor_id || PAYMENT_TYPES.has(e.type)) continue;
      const t = Date.parse(e.ts);
      const a = by.get(e.visitor_id);
      if (!a) by.set(e.visitor_id, { visitorId: e.visitor_id, personId: e.user_id, firstMs: t, lastMs: t });
      else {
        if (t < a.firstMs) {
          a.firstMs = t;
          a.personId = e.user_id;
        }
        a.lastMs = Math.max(a.lastMs, t);
      }
    }
    return [...by.values()];
  }

  private traits(siteId: string, personId?: string): Map<string, Map<string, { value: string; t: number }>> {
    const out = new Map<string, Map<string, { value: string; t: number }>>();
    for (const e of this.events_) {
      if (e.site_id !== siteId || e.type !== "identify" || !e.user_id || (personId !== undefined && e.user_id !== personId)) continue;
      const t = Date.parse(e.ts);
      const keys = out.get(e.user_id) ?? new Map<string, { value: string; t: number }>();
      for (const [k, value] of rawTraits(e.props)) {
        const had = keys.get(k);
        if (!had || t >= had.t) keys.set(k, { value, t });
      }
      out.set(e.user_id, keys);
    }
    return out;
  }

  private summaries(siteId: string): PersonSummary[] {
    const by = new Map<string, { first: number; last: number; devices: number }>();
    for (const a of this.aliases(siteId)) {
      const p = by.get(a.personId);
      if (!p) by.set(a.personId, { first: a.firstMs, last: a.lastMs, devices: 1 });
      else {
        p.first = Math.min(p.first, a.firstMs);
        p.last = Math.max(p.last, a.lastMs);
        p.devices++;
      }
    }
    return [...by].map(([personId, p]) => ({ personId, firstSeen: iso(p.first), lastSeen: iso(p.last), deviceCount: p.devices }));
  }

  async list(siteId: string, { search, limit, offset }: PersonListOptions): Promise<PersonSummary[]> {
    let rows = this.summaries(siteId);
    const q = search?.toLowerCase();
    if (q) {
      const traits = this.traits(siteId);
      rows = rows.filter((r) => r.personId.toLowerCase().includes(q) || [...(traits.get(r.personId)?.values() ?? [])].some((v) => v.value.toLowerCase().includes(q)));
    }
    rows.sort((a, b) => Date.parse(b.lastSeen) - Date.parse(a.lastSeen) || (a.personId < b.personId ? -1 : a.personId > b.personId ? 1 : 0));
    return rows.slice(offset, offset + limit);
  }

  async get(siteId: string, personId: string): Promise<Person | null> {
    const summary = this.summaries(siteId).find((s) => s.personId === personId);
    if (!summary) return null;
    const devices = this.aliases(siteId)
      .filter((a) => a.personId === personId)
      .sort((a, b) => b.lastMs - a.lastMs || (a.visitorId < b.visitorId ? -1 : 1))
      .map((a) => ({ visitorId: a.visitorId, firstSeen: iso(a.firstMs), lastSeen: iso(a.lastMs) }));
    const ids = new Set(devices.map((d) => d.visitorId));
    const pageviews = new Set<string>();
    const customs = new Set<string>();
    let first = Infinity;
    let last = -Infinity;
    for (const e of this.events_) {
      if (e.site_id !== siteId || !ids.has(e.visitor_id) || (e.type !== "pageview" && e.type !== "event")) continue;
      (e.type === "pageview" ? pageviews : customs).add(e.event_id);
      const t = Date.parse(e.ts);
      first = Math.min(first, t);
      last = Math.max(last, t);
    }
    const keys = this.traits(siteId, personId).get(personId) ?? new Map();
    const properties: Record<string, unknown> = {};
    for (const k of [...keys.keys()].sort()) properties[k] = parseTrait(keys.get(k)!.value);
    return {
      ...summary,
      properties,
      devices,
      activity: { pageviews: pageviews.size, events: customs.size, firstEvent: Number.isFinite(first) ? iso(first) : null, lastEvent: Number.isFinite(last) ? iso(last) : null },
    };
  }

  async events(siteId: string, personId: string, limit: number, offset: number): Promise<PersonEvent[]> {
    const ids = new Set(this.aliases(siteId).filter((a) => a.personId === personId).map((a) => a.visitorId));
    const newest = new Map<string, StoredEvent>();
    for (const e of this.events_) {
      if (e.site_id !== siteId || !ids.has(e.visitor_id) || (e.type !== "pageview" && e.type !== "event")) continue;
      const had = newest.get(e.event_id);
      if (!had || Date.parse(e.ts) > Date.parse(had.ts)) newest.set(e.event_id, e);
    }
    return [...newest.values()]
      .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts) || (a.event_id < b.event_id ? 1 : a.event_id > b.event_id ? -1 : 0))
      .slice(offset, offset + limit)
      .map((e) => ({
        id: e.event_id,
        ts: new Date(Date.parse(e.ts)).toISOString(),
        type: e.type === "event" ? "event" : "pageview",
        name: e.name,
        host: e.host,
        path: e.path,
        referrer: e.referrer,
        country: e.country,
        device: e.device,
        browser: e.browser,
        os: e.os,
        props: parseProps(e.props),
        visitorId: e.visitor_id,
      }));
  }

  async traitsOf(siteId: string, personIds: readonly string[], keys: readonly string[]): Promise<Record<string, Record<string, unknown>>> {
    const out: Record<string, Record<string, unknown>> = {};
    const all = this.traits(siteId);
    for (const id of personIds) {
      const had = all.get(id);
      if (!had) continue;
      for (const k of keys) {
        const v = had.get(k);
        if (v) (out[id] ??= {})[k] = parseTrait(v.value);
      }
    }
    return out;
  }

  async personOf(siteId: string, visitorId: string): Promise<string | null> {
    return this.aliases(siteId).find((a) => a.visitorId === visitorId)?.personId ?? null;
  }
}
