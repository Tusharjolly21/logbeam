import { readFileSync } from "node:fs";
import { createClient } from "@clickhouse/client-web";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dayBounds, dayExportSql, EXPORT_COLUMNS, WRITE_SETTINGS } from "./sql";
import type { Destination } from "./types";

/**
 * Checks the warehouse export SQL on a throwaway ClickHouse:
 *
 *   CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
 *
 * CI has no bucket, so the real s3() statement is only parsed (EXPLAIN AST); the same statement with s3()
 * swapped for a local file() is run and the file read back. Skipped when the variable is not set.
 */
const url = process.env.CLICKHOUSE_PARITY_URL;
const DB = "logbeam_warehouse_test";
const dest: Destination = { provider: "r2", location: "0123456789abcdef0123456789abcdef", bucket: "analytics", prefix: "logbeam", format: "parquet", accessKeyId: "AKIAIOSFODNN7EXAMPLE" };
const SECRET = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";

describe.skipIf(!url)("warehouse export SQL on ClickHouse", () => {
  const admin = url ? createClient({ url, database: "default" }) : null;
  const ch = url ? createClient({ url, database: DB }) : null;
  const row = (event_id: string, site_id: string, ts: string) => ({
    event_id, site_id, ts, type: "pageview", name: "page_view", host: "x.com", path: "/", referrer: "", utm: { utm_source: "hn" },
    country: "DE", visitor_id: "v1", session_id: "", user_id: "", props: '{"a":1}',
  });

  beforeAll(async () => {
    await admin!.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    const ddl = readFileSync(new URL("../../../../db/clickhouse/001_events.sql", import.meta.url), "utf8").replaceAll("logbeam.", `${DB}.`).replace("DATABASE IF NOT EXISTS logbeam", `DATABASE IF NOT EXISTS ${DB}`);
    for (const stmt of ddl.split(/;\s*\n/).map((s) => s.trim()).filter((s) => s.replace(/^--.*$/gm, "").trim())) await admin!.command({ query: stmt });
    await admin!.insert({
      table: `${DB}.events`,
      format: "JSONEachRow",
      clickhouse_settings: { date_time_input_format: "best_effort" },
      values: [
        row("e1", "s1", "2026-12-06 23:59:59.999"),
        row("e2", "s1", "2026-12-07 00:00:00.000"),
        row("e3", "s1", "2026-12-07 12:00:00.000"),
        row("e3", "s1", "2026-12-07 12:00:01.000"),
        row("e4", "s1", "2026-12-08 00:00:00.000"),
        row("e5", "s2", "2026-12-07 12:00:00.000"),
      ],
    });
  }, 60_000);

  afterAll(async () => {
    await admin?.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    await admin?.close();
    await ch?.close();
  });

  const params = { site: "s1", ...dayBounds("2026-12-07") };

  it("parses the real s3() statement", async () => {
    for (const format of ["parquet", "jsonl"] as const) {
      const rs = await ch!.query({ query: `EXPLAIN AST ${dayExportSql({ ...dest, format }, SECRET, "s1", "2026-12-07")}`, query_params: params, format: "TabSeparatedRaw" });
      expect(await rs.text()).toContain("InsertQuery");
    }
  });

  it("writes one site's day, each event once, every column", async () => {
    for (const format of ["Parquet", "JSONEachRow"]) {
      const file = `logbeam_wh_${format}_${Date.now()}.${format === "Parquet" ? "parquet" : "jsonl.gz"}`;
      const sql = dayExportSql(dest, SECRET, "s1", "2026-12-07").replace(/^INSERT INTO FUNCTION s3\([^\n]*\)$/m, `INSERT INTO FUNCTION file('${file}', '${format}')`);
      expect(sql).toMatch(/^INSERT INTO FUNCTION file\(/);
      await ch!.command({ query: sql, query_params: params, clickhouse_settings: { ...WRITE_SETTINGS } });
      const cols = await ch!.query({ query: `DESCRIBE file('${file}', '${format}')`, format: "JSONEachRow" });
      expect((await cols.json<{ name: string }>()).map((c) => c.name), format).toEqual(EXPORT_COLUMNS.split(", "));
      const rs = await ch!.query({ query: `SELECT event_id, toString(ts) AS ts, utm, props FROM file('${file}', '${format}') ORDER BY event_id`, format: "JSONEachRow" });
      const rows = await rs.json<{ event_id: string; ts: string; utm: Record<string, string>; props: string }>();
      expect(rows.map((r) => r.event_id), format).toEqual(["e2", "e3"]);
      expect(rows[0]!.utm).toEqual({ utm_source: "hn" });
      expect(rows[0]!.props).toBe('{"a":1}');
      expect(rows[1]!.ts).toContain("2026-12-07 12:00:00");
    }
  });
});
