import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import { AI_HOSTS, isAiHost } from "./ai-sources";
import type { DaySpan, ImportedDimension, ImportedSource, ImportedTotals } from "./imported";
import type { EventRow, Row } from "./types";

const WHERE = "site_id = {site:String} AND dimension = {dim:String} AND date BETWEEN {first:Date} AND {last:Date}";

/** Reads imported_daily (db/clickhouse/004_imported_daily.sql). Rows are summed, never assumed unique. */
export class ClickHouseImported implements ImportedSource {
  constructor(private readonly client: ClickHouseClient, private readonly table = "imported_daily") {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env): ClickHouseImported {
    return new ClickHouseImported(clickHouseClient(env, { timeoutMs: 15_000, readonly: true }));
  }


  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }

  async totals(siteId: string, days: DaySpan): Promise<ImportedTotals> {
    const [r] = await this.rows<Record<keyof ImportedTotals, string>>(
      `SELECT sum(visitors) AS visitors, sum(pageviews) AS pageviews, sum(visits) AS visits, sum(bounces) AS bounces, sum(visit_duration) AS visitDuration
       FROM ${this.table} WHERE ${WHERE}`,
      { site: siteId, ...days, dim: "total" },
    );
    return {
      visitors: Number(r?.visitors ?? 0),
      pageviews: Number(r?.pageviews ?? 0),
      visits: Number(r?.visits ?? 0),
      bounces: Number(r?.bounces ?? 0),
      visitDuration: Number(r?.visitDuration ?? 0),
    };
  }

  async daily(siteId: string, days: DaySpan) {
    // Not aliased as "date": ClickHouse would read the WHERE clause's date as the alias.
    const rows = await this.rows<{ day: string; pageviews: string; visitors: string }>(
      `SELECT toString(date) AS day, sum(pageviews) AS pageviews, sum(visitors) AS visitors
       FROM ${this.table} WHERE ${WHERE}
       GROUP BY day ORDER BY day`,
      { site: siteId, ...days, dim: "total" },
    );
    return rows.map((r) => ({ date: r.day, pageviews: Number(r.pageviews), visitors: Number(r.visitors) }));
  }

  async breakdown(siteId: string, days: DaySpan, dimension: ImportedDimension, limit: number): Promise<Row[]> {
    const ai = dimension === "ai_source";
    const rows = await this.rows<{ key: string; pageviews: string; visitors: string }>(
      `SELECT key, sum(visitors) AS visitors, sum(pageviews) AS pageviews
       FROM ${this.table} WHERE ${WHERE}
       ${ai ? "AND arrayExists(h -> key = h OR endsWith(key, concat('.', h)), {ai:Array(String)})" : ""}
       GROUP BY key ORDER BY visitors DESC, pageviews DESC, key ASC
       LIMIT {limit:UInt32}`,
      { site: siteId, ...days, dim: ai ? "source" : dimension, limit, ...(ai ? { ai: [...AI_HOSTS] } : {}) },
    );
    return rows.map((r) => ({ key: r.key, pageviews: Number(r.pageviews), visitors: Number(r.visitors) }));
  }

  async events(siteId: string, days: DaySpan, limit: number): Promise<EventRow[]> {
    const rows = await this.rows<{ key: string; events: string; visitors: string }>(
      `SELECT key, sum(events) AS events, sum(visitors) AS visitors
       FROM ${this.table} WHERE ${WHERE}
       GROUP BY key ORDER BY visitors DESC, events DESC, key ASC
       LIMIT {limit:UInt32}`,
      { site: siteId, ...days, dim: "event", limit },
    );
    return rows.map((r) => ({ key: r.key, events: Number(r.events), visitors: Number(r.visitors) }));
  }
}

/** One imported_daily row, for MemoryImported. */
export interface ImportedDailyRow {
  siteId: string;
  importId: string;
  date: string;
  dimension: string;
  key: string;
  visitors: number;
  pageviews: number;
  visits: number;
  bounces: number;
  visitDuration: number;
  events: number;
}

const byRank = <T extends { key: string; visitors: number }>(second: (r: T) => number) => (a: T, b: T) =>
  b.visitors - a.visitors || second(b) - second(a) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** In-memory imported_daily, with the same answers as ClickHouseImported (checked by the parity test). */
export class MemoryImported implements ImportedSource {
  constructor(private readonly data: ImportedDailyRow[] = []) {}

  private pick(siteId: string, days: DaySpan, dimension: string) {
    return this.data.filter((r) => r.siteId === siteId && r.dimension === dimension && r.date >= days.first && r.date <= days.last);
  }

  private grouped<T>(rows: readonly ImportedDailyRow[], by: (r: ImportedDailyRow) => string, make: (key: string, rs: ImportedDailyRow[]) => T): T[] {
    const groups = new Map<string, ImportedDailyRow[]>();
    for (const r of rows) groups.set(by(r), [...(groups.get(by(r)) ?? []), r]);
    return [...groups.entries()].map(([k, rs]) => make(k, rs));
  }

  async totals(siteId: string, days: DaySpan): Promise<ImportedTotals> {
    const t = { visitors: 0, pageviews: 0, visits: 0, bounces: 0, visitDuration: 0 };
    for (const r of this.pick(siteId, days, "total")) {
      t.visitors += r.visitors;
      t.pageviews += r.pageviews;
      t.visits += r.visits;
      t.bounces += r.bounces;
      t.visitDuration += r.visitDuration;
    }
    return t;
  }

  async daily(siteId: string, days: DaySpan) {
    return this.grouped(this.pick(siteId, days, "total"), (r) => r.date, (date, rs) => ({ date, pageviews: sum(rs, "pageviews"), visitors: sum(rs, "visitors") })).sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  async breakdown(siteId: string, days: DaySpan, dimension: ImportedDimension, limit: number): Promise<Row[]> {
    const ai = dimension === "ai_source";
    const rows = this.pick(siteId, days, ai ? "source" : dimension).filter((r) => !ai || isAiHost(r.key));
    return this.grouped(rows, (r) => r.key, (key, rs) => ({ key, pageviews: sum(rs, "pageviews"), visitors: sum(rs, "visitors") }))
      .sort(byRank<Row>((r) => r.pageviews))
      .slice(0, limit);
  }

  async events(siteId: string, days: DaySpan, limit: number): Promise<EventRow[]> {
    return this.grouped(this.pick(siteId, days, "event"), (r) => r.key, (key, rs) => ({ key, events: sum(rs, "events"), visitors: sum(rs, "visitors") }))
      .sort(byRank<EventRow>((r) => r.events))
      .slice(0, limit);
  }
}

const sum = (rs: readonly ImportedDailyRow[], k: "visitors" | "pageviews" | "events") => rs.reduce((n, r) => n + r[k], 0);
