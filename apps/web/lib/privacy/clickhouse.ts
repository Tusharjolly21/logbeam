import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import { parseProps } from "../stats/props";
import type { DeleteCounts, PrivacyStore, Subject, SubjectEvent, SubjectScope } from "./types";

export interface PrivacyTables {
  events: string;
  aliases: string;
  properties: string;
}

const DEFAULT_TABLES: PrivacyTables = { events: "events", aliases: "person_aliases", properties: "person_properties" };

/** A subject's events. {user:String} is '' for a visitor subject, which must then match no user id. */
const SUBJECT_EVENTS = `site_id = {site:String} AND (visitor_id IN {ids:Array(String)} OR ({user:String} != '' AND user_id = {user:String}))`;

/**
 * Reads and deletes one subject's rows in events, person_aliases and person_properties. Deletes are
 * ALTER TABLE ... DELETE mutations, like data retention (lib/retention/clickhouse.ts): ClickHouse applies them
 * in the background, so the call returns before the rows are gone. Needs the ALTER DELETE grant on the
 * three tables.
 */
export class ClickHousePrivacy implements PrivacyStore {
  constructor(
    private readonly client: ClickHouseClient,
    private readonly t: PrivacyTables = DEFAULT_TABLES,
  ) {}

  static fromEnv(env: Record<string, string | undefined> = process.env): ClickHousePrivacy {
    return new ClickHousePrivacy(clickHouseClient(env, { timeoutMs: 60_000, readonly: false }));
  }

  async scope(siteId: string, subject: Subject): Promise<SubjectScope> {
    if (subject.kind === "visitor") return { visitorIds: [subject.id], userId: null };
    const rows = await this.rows<{ visitor_id: string }>(
      `SELECT visitor_id FROM (SELECT visitor_id, argMinMerge(person) AS person_id FROM ${this.t.aliases}
                               WHERE site_id = {site:String} GROUP BY visitor_id)
       WHERE person_id = {person:String}`,
      { site: siteId, person: subject.id },
    );
    const ids = new Set(rows.map((r) => r.visitor_id));
    ids.add(`user:${subject.id}`);
    return { visitorIds: [...ids].sort(), userId: subject.id };
  }

  private params(siteId: string, scope: SubjectScope) {
    return { site: siteId, ids: scope.visitorIds, user: scope.userId ?? "" };
  }

  async events(siteId: string, scope: SubjectScope, limit: number): Promise<SubjectEvent[]> {
    const rows = await this.rows<Record<string, unknown>>(
      `SELECT event_id, toUnixTimestamp64Milli(ts) AS ts_ms, type, name, host, path, referrer, utm, country, device, browser, os,
              visitor_id, session_id, user_id, props
       FROM ${this.t.events}
       WHERE ${SUBJECT_EVENTS}
       ORDER BY ts ASC, event_id ASC
       LIMIT 1 BY event_id
       LIMIT {limit:UInt32}`,
      { ...this.params(siteId, scope), limit },
    );
    return rows.map((r) => ({
      event_id: String(r.event_id),
      ts: new Date(Number(r.ts_ms)).toISOString(),
      type: String(r.type),
      name: String(r.name),
      host: String(r.host),
      path: String(r.path),
      referrer: String(r.referrer),
      utm: (r.utm ?? {}) as Record<string, string>,
      country: String(r.country),
      device: String(r.device),
      browser: String(r.browser),
      os: String(r.os),
      visitor_id: String(r.visitor_id),
      session_id: String(r.session_id),
      user_id: String(r.user_id),
      props: parseProps(String(r.props)),
    }));
  }

  async traits(siteId: string, scope: SubjectScope): Promise<Record<string, unknown>> {
    if (!scope.userId) return {};
    const rows = await this.rows<{ key: string; current: string }>(
      `SELECT key, argMax(value, ts) AS current FROM ${this.t.properties}
       WHERE site_id = {site:String} AND person_id = {user:String} GROUP BY key ORDER BY key`,
      this.params(siteId, scope),
    );
    const out: Record<string, unknown> = {};
    for (const r of rows) {
      try {
        out[r.key] = JSON.parse(r.current);
      } catch {
        out[r.key] = r.current;
      }
    }
    return out;
  }

  async delete(siteId: string, scope: SubjectScope): Promise<DeleteCounts> {
    const params = this.params(siteId, scope);
    const targets = [
      ["events", this.t.events, SUBJECT_EVENTS, "count()"],
      ["links", this.t.aliases, "site_id = {site:String} AND visitor_id IN {ids:Array(String)}", "uniqExact(visitor_id)"],
      ["traits", this.t.properties, "site_id = {site:String} AND {user:String} != '' AND person_id = {user:String}", "uniqExact(key)"],
    ] as const;
    const counts: DeleteCounts = { events: 0, links: 0, traits: 0 };
    for (const [what, table, where, measure] of targets) {
      const [row] = await this.rows<{ n: string | number }>(`SELECT ${measure} AS n FROM ${table} WHERE ${where}`, params);
      counts[what] = Number(row?.n ?? 0);
      // Counting first avoids queueing a mutation that would change nothing.
      if (counts[what] > 0) await this.client.command({ query: `ALTER TABLE ${table} DELETE WHERE ${where}`, query_params: params });
    }
    return counts;
  }

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }
}
