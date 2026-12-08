import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import { parseProps } from "../stats/props";
import type { Person, PersonEvent, PersonListOptions, PersonStore, PersonSummary } from "./types";

export interface PersonTables {
  events: string;
  aliases: string;
  properties: string;
}

const DEFAULT_TABLES: PersonTables = { events: "events", aliases: "person_aliases", properties: "person_properties" };

const iso = (ms: string | number) => new Date(Number(ms)).toISOString();

function parseTrait(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Reads people from person_aliases and person_properties (db/clickhouse/005_persons.sql), and their events
 * from `events`. Both person tables merge rows in the background, so every read aggregates: argMinMerge for
 * an anonymous id's person, argMax(value, ts) for a trait. Never FINAL.
 */
export class ClickHousePersons implements PersonStore {
  constructor(
    private readonly client: ClickHouseClient,
    private readonly t: PersonTables = DEFAULT_TABLES,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env): ClickHousePersons {
    return new ClickHousePersons(clickHouseClient(env, { timeoutMs: 15_000, readonly: true }));
  }

  /** Each anonymous id of the site with its person and the span of its signed-in events. */
  private get aliases(): string {
    return `SELECT visitor_id, argMinMerge(person) AS person_id, min(first_seen) AS first_at, max(last_seen) AS last_at
            FROM ${this.t.aliases} WHERE site_id = {site:String} GROUP BY visitor_id`;
  }

  /** The anonymous ids of one person. */
  private get devicesOf(): string {
    return `SELECT visitor_id FROM (${this.aliases}) WHERE person_id = {person:String}`;
  }

  async list(siteId: string, { search, limit, offset }: PersonListOptions): Promise<PersonSummary[]> {
    const where = search
      ? `WHERE positionCaseInsensitiveUTF8(person_id, {q:String}) > 0
           OR person_id IN (SELECT person_id FROM (SELECT person_id, key, argMax(value, ts) AS v FROM ${this.t.properties}
                            WHERE site_id = {site:String} GROUP BY person_id, key) WHERE positionCaseInsensitiveUTF8(v, {q:String}) > 0)`
      : "";
    const rows = await this.rows<{ person_id: string; first_ms: string; last_ms: string; devices: string }>(
      `SELECT person_id, toUnixTimestamp64Milli(min(first_at)) AS first_ms, toUnixTimestamp64Milli(max(last_at)) AS last_ms, count() AS devices
       FROM (${this.aliases})
       ${where}
       GROUP BY person_id
       ORDER BY last_ms DESC, person_id ASC
       LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
      { site: siteId, q: search ?? "", limit, offset },
    );
    return rows.map((r) => ({ personId: r.person_id, firstSeen: iso(r.first_ms), lastSeen: iso(r.last_ms), deviceCount: Number(r.devices) }));
  }

  async traitsOf(siteId: string, personIds: readonly string[], keys: readonly string[]): Promise<Record<string, Record<string, unknown>>> {
    if (personIds.length === 0 || keys.length === 0) return {};
    const rows = await this.rows<{ person_id: string; key: string; current: string }>(
      `SELECT person_id, key, argMax(value, ts) AS current FROM ${this.t.properties}
       WHERE site_id = {site:String} AND person_id IN {ids:Array(String)} AND key IN {keys:Array(String)}
       GROUP BY person_id, key`,
      { site: siteId, ids: [...personIds], keys: [...keys] },
    );
    const out: Record<string, Record<string, unknown>> = {};
    for (const r of rows) (out[r.person_id] ??= {})[r.key] = parseTrait(r.current);
    return out;
  }

  async get(siteId: string, personId: string): Promise<Person | null> {
    const p = { site: siteId, person: personId };
    const [devices, traits, [activity]] = await Promise.all([
      this.rows<{ visitor_id: string; first_ms: string; last_ms: string }>(
        `SELECT visitor_id, toUnixTimestamp64Milli(first_at) AS first_ms, toUnixTimestamp64Milli(last_at) AS last_ms
         FROM (${this.aliases}) WHERE person_id = {person:String}
         ORDER BY last_ms DESC, visitor_id ASC`,
        p,
      ),
      this.rows<{ key: string; current: string }>(
        `SELECT key, argMax(value, ts) AS current FROM ${this.t.properties}
         WHERE site_id = {site:String} AND person_id = {person:String} GROUP BY key ORDER BY key`,
        p,
      ),
      this.rows<{ pageviews: string; events: string; n: string; first_ms: string; last_ms: string }>(
        `SELECT uniqExactIf(event_id, type = 'pageview') AS pageviews, uniqExactIf(event_id, type = 'event') AS events, count() AS n,
                toUnixTimestamp64Milli(min(ts)) AS first_ms, toUnixTimestamp64Milli(max(ts)) AS last_ms
         FROM ${this.t.events}
         WHERE site_id = {site:String} AND type IN ('pageview', 'event') AND visitor_id IN (${this.devicesOf})`,
        p,
      ),
    ]);
    if (devices.length === 0) return null;
    const properties: Record<string, unknown> = {};
    for (const t of traits) properties[t.key] = parseTrait(t.current);
    const any = Number(activity?.n ?? 0) > 0;
    return {
      personId,
      firstSeen: iso(Math.min(...devices.map((d) => Number(d.first_ms)))),
      lastSeen: iso(Math.max(...devices.map((d) => Number(d.last_ms)))),
      deviceCount: devices.length,
      properties,
      devices: devices.map((d) => ({ visitorId: d.visitor_id, firstSeen: iso(d.first_ms), lastSeen: iso(d.last_ms) })),
      activity: {
        pageviews: Number(activity?.pageviews ?? 0),
        events: Number(activity?.events ?? 0),
        firstEvent: any ? iso(activity!.first_ms) : null,
        lastEvent: any ? iso(activity!.last_ms) : null,
      },
    };
  }

  async events(siteId: string, personId: string, limit: number, offset: number): Promise<PersonEvent[]> {
    const rows = await this.rows<Record<string, string>>(
      `SELECT event_id, visitor_id, toUnixTimestamp64Milli(ts) AS ts_ms, type, name, host, path, referrer, country, device, browser, os, props
       FROM ${this.t.events}
       WHERE site_id = {site:String} AND type IN ('pageview', 'event') AND visitor_id IN (${this.devicesOf})
       ORDER BY ts DESC, event_id DESC
       LIMIT 1 BY event_id
       LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
      { site: siteId, person: personId, limit, offset },
    );
    return rows.map((r) => ({
      id: r.event_id!,
      ts: iso(r.ts_ms!),
      type: r.type === "event" ? "event" : "pageview",
      name: r.name!,
      host: r.host!,
      path: r.path!,
      referrer: r.referrer!,
      country: r.country!,
      device: r.device!,
      browser: r.browser!,
      os: r.os!,
      props: parseProps(r.props!),
      visitorId: r.visitor_id!,
    }));
  }

  async personOf(siteId: string, visitorId: string): Promise<string | null> {
    const [row] = await this.rows<{ person_id: string; n: string }>(
      `SELECT argMinMerge(person) AS person_id, count() AS n FROM ${this.t.aliases} WHERE site_id = {site:String} AND visitor_id = {visitor:String}`,
      { site: siteId, visitor: visitorId },
    );
    return row && Number(row.n) > 0 && row.person_id ? row.person_id : null;
  }

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }
}
