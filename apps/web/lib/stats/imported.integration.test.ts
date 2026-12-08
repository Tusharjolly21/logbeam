import { readFileSync } from "node:fs";
import { createClient } from "@clickhouse/client-web";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DaySpan, ImportedDimension } from "./imported";
import { IMPORTED_DIMENSIONS } from "./imported";
import { ClickHouseImported, MemoryImported, type ImportedDailyRow } from "./imported-sources";

/**
 * Runs imported_daily's real queries on a throwaway ClickHouse and checks them against the memory version:
 *
 *   CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
 *
 * CI sets it (a ClickHouse service in .github/workflows/ci.yml); skipped locally when it is not set.
 */
const url = process.env.CLICKHOUSE_PARITY_URL;
const DB = "logbeam_imported_test";

const rows: ImportedDailyRow[] = [];
const add = (date: string, dimension: string, key: string, visitors: number, extra: Partial<ImportedDailyRow> = {}) =>
  rows.push({ siteId: "s1", importId: "imp_1", date, dimension, key, visitors, pageviews: visitors * 3, visits: visitors + 1, bounces: 1, visitDuration: visitors * 40, events: 0, ...extra });
for (const [i, date] of ["2024-03-01", "2024-03-02", "2024-03-03", "2024-03-31", "2024-04-01"].entries()) {
  add(date, "total", "", 10 + i);
  add(date, "page", "/", 5);
  add(date, "page", `/p${i % 2}`, 3 + i);
  add(date, "entry_page", "/", 4);
  add(date, "exit_page", "/bye", 2);
  add(date, "source", "", 4);
  add(date, "source", "google.com", 3);
  add(date, "source", "chatgpt.com", 1 + i);
  add(date, "source", "sub.perplexity.ai", 1);
  add(date, "utm_campaign", "launch", 2);
  add(date, "country", "DE", 2);
  add(date, "device", "mobile", 2);
  add(date, "browser", "Firefox", 2);
  add(date, "os", "Linux", 2);
  add(date, "event", "Signup", 1 + i, { events: 2 + i, pageviews: 0 });
  add(date, "event", "Download", 2, { events: 2, pageviews: 0 });
}
// A second row for the same cell (the table sums them) and rows that must never show.
add("2024-03-02", "page", "/", 7, { importId: "imp_2" });
rows.push({ ...rows[0]!, siteId: "s2", visitors: 1000 });

describe.skipIf(!url)("imported_daily on ClickHouse", () => {
  const admin = url ? createClient({ url, database: "default" }) : null;
  const ch = new ClickHouseImported(createClient({ url, database: DB }));
  const mem = new MemoryImported(rows);
  const spans: DaySpan[] = [
    { first: "2024-03-01", last: "2024-03-31" },
    { first: "2024-03-02", last: "2024-03-02" },
    { first: "2024-04-02", last: "2024-04-30" },
  ];

  beforeAll(async () => {
    await admin!.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    await admin!.command({ query: `CREATE DATABASE ${DB}` });
    const ddl = readFileSync(new URL("../../../../db/clickhouse/004_imported_daily.sql", import.meta.url), "utf8").replaceAll("logbeam.", `${DB}.`);
    await admin!.command({ query: ddl.trim().replace(/;$/, "") });
    await admin!.insert({
      table: `${DB}.imported_daily`,
      format: "JSONEachRow",
      values: rows.map((r) => ({ site_id: r.siteId, import_id: r.importId, date: r.date, dimension: r.dimension, key: r.key, visitors: r.visitors, pageviews: r.pageviews, visits: r.visits, bounces: r.bounces, visit_duration: r.visitDuration, events: r.events })),
    });
  }, 60_000);

  afterAll(async () => {
    await admin?.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    await admin?.close();
  });

  it("totals and days", async () => {
    for (const span of spans) {
      expect(await ch.totals("s1", span)).toEqual(await mem.totals("s1", span));
      expect(await ch.daily("s1", span)).toEqual(await mem.daily("s1", span));
    }
    expect((await ch.totals("s1", spans[0]!)).visitors).toBe(10 + 11 + 12 + 13);
  });

  it("breakdowns", async () => {
    for (const span of spans) {
      for (const dim of IMPORTED_DIMENSIONS as readonly ImportedDimension[]) {
        for (const limit of [1, 2, 10]) expect(await ch.breakdown("s1", span, dim, limit), `${dim} ${limit}`).toEqual(await mem.breakdown("s1", span, dim, limit));
      }
    }
    expect((await ch.breakdown("s1", spans[0]!, "ai_source", 10)).map((r) => r.key)).toEqual(["chatgpt.com", "sub.perplexity.ai"]);
  });

  it("events", async () => {
    for (const span of spans) for (const limit of [1, 10]) expect(await ch.events("s1", span, limit)).toEqual(await mem.events("s1", span, limit));
  });
});
