import { readFileSync } from "node:fs";
import { createClient, type ClickHouseClient } from "@clickhouse/client-web";
import { createMemorySiteStore, createSiteService } from "@logbeam/sites";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClickHouseEventPurger } from "./clickhouse";
import { runRetention } from "./job";

/**
 * Runs the retention job's real SQL (ALTER TABLE ... DELETE mutations) on a throwaway ClickHouse,
 * in its own database so it can run next to the stats parity test:
 *
 *   CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
 *
 * CI sets it (a ClickHouse service in .github/workflows/ci.yml); skipped locally when it is not set.
 */
const url = process.env.CLICKHOUSE_PARITY_URL;
const DB = "logbeam_retention_test";
const NOW = new Date("2026-12-07T06:30:00Z");

describe.skipIf(!url)("retention on ClickHouse", () => {
  let admin: ClickHouseClient;
  let purger: ClickHouseEventPurger;
  const store = createMemorySiteStore();
  const ids: Record<"small" | "big", string> = { small: "", big: "" };

  const count = async (where = "1", table = "events") => {
    const rs = await admin.query({ query: `SELECT count() AS n FROM ${DB}.${table} WHERE ${where}`, format: "JSONEachRow" });
    return Number((await rs.json<{ n: string }>())[0]!.n);
  };
  /** Mutations are applied in the background on a real server. */
  const settled = async () => {
    for (let i = 0; i < 100 && (await purger.isBusy()); i++) await new Promise((r) => setTimeout(r, 100));
  };

  beforeAll(async () => {
    admin = createClient({ url, database: "default" });
    await admin.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    for (const file of ["001_events.sql", "004_imported_daily.sql", "005_persons.sql"]) {
      const ddl = readFileSync(new URL(`../../../../db/clickhouse/${file}`, import.meta.url), "utf8").replaceAll("logbeam.", `${DB}.`).replace("DATABASE IF NOT EXISTS logbeam", `DATABASE IF NOT EXISTS ${DB}`);
      for (const stmt of ddl.split(";").map((s) => s.trim()).filter((s) => s.replace(/^--.*$/gm, "").trim())) await admin.command({ query: stmt });
    }

    const svc = createSiteService(store);
    for (const [key, ws] of [["small", "w-small"], ["big", "w-big"]] as const) {
      const r = await svc.create(ws, { domain: `${key}.example.com` }, { maxSites: 5 });
      if (!r.ok) throw new Error(r.error);
      ids[key] = r.value.id;
    }
    const row = (site_id: string, ts: string, n: number) => ({
      event_id: `${site_id}-${n}`, site_id, ts, type: "pageview", name: "page_view", host: "x", path: "/", referrer: "",
      utm: {}, country: "", visitor_id: "v", session_id: "", user_id: "", props: "{}",
    });
    await admin.insert({
      table: `${DB}.events`,
      format: "JSONEachRow",
      clickhouse_settings: { date_time_input_format: "best_effort" },
      values: [
        row(ids.small, "2024-01-01 00:00:00.000", 1),
        row(ids.small, "2025-12-06 23:59:59.999", 2),
        row(ids.small, "2025-12-07 00:00:00.000", 3),
        row(ids.big, "2021-06-01 00:00:00.000", 4),
        row(ids.big, "2024-01-01 00:00:00.000", 5),
        row("deleted-site", "2026-12-01 00:00:00.000", 6),
      ],
    });
    const day = (site_id: string, date: string) => ({ site_id, import_id: "imp", date, dimension: "total", key: "", visitors: 1, pageviews: 1, visits: 1, bounces: 0, visit_duration: 0, events: 0 });
    await admin.insert({
      table: `${DB}.imported_daily`,
      format: "JSONEachRow",
      values: [day(ids.small, "2025-12-06"), day(ids.small, "2025-12-07"), day(ids.big, "2022-12-06"), day(ids.big, "2022-12-07")],
    });
    // People of the small site: one device link and one trait from before its cutoff, one link after it.
    const alias = (site: string, visitor: string, at: string) =>
      `SELECT '${site}', '${visitor}', argMinState('u1', toDateTime64('${at}', 3, 'UTC')), toDateTime64('${at}', 3, 'UTC'), toDateTime64('${at}', 3, 'UTC')`;
    await admin.command({ query: `INSERT INTO ${DB}.person_aliases ${alias(ids.small, "old", "2025-01-01 00:00:00")} UNION ALL ${alias(ids.small, "new", "2026-01-01 00:00:00")}` });
    await admin.command({ query: `INSERT INTO ${DB}.person_properties VALUES ('${ids.small}', 'u1', 'plan', '"pro"', '2025-01-01 00:00:00.000')` });
    purger = ClickHouseEventPurger.fromEnv({ CLICKHOUSE_URL: url, CLICKHOUSE_DATABASE: DB });
  }, 60_000);

  afterAll(async () => {
    await admin?.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    await admin?.close();
  });

  it("lists stored sites and is idle before anything runs", async () => {
    expect((await purger.listSiteIds()).sort()).toEqual([ids.small, ids.big, "deleted-site"].sort());
    expect(await purger.isBusy()).toBe(false);
  });

  it("deletes past each plan's cutoff and the events of deleted sites", async () => {
    const policy = async (ws: string) => (ws === "w-small" ? 12 : 48);
    const report = await runRetention({ sites: store, purger, policy, now: NOW });
    expect(report).toEqual({
      status: "done",
      retention: [
        { months: 12, cutoff: "2025-12-07T00:00:00.000Z", sites: 1, rows: 5 },
        { months: 48, cutoff: "2022-12-07T00:00:00.000Z", sites: 1, rows: 2 },
      ],
      orphans: { sites: 1 },
      failedWorkspaces: [],
    });
    await settled();
    expect(await count()).toBe(2);
    expect(await count(`site_id = '${ids.small}' AND ts = '2025-12-07 00:00:00.000'`)).toBe(1);
    expect(await count(`site_id = '${ids.big}' AND ts = '2024-01-01 00:00:00.000'`)).toBe(1);
    // Imported days are kept from the cutoff's own day on.
    expect(await count("1", "imported_daily")).toBe(2);
    expect(await count(`date IN ('2025-12-07', '2022-12-07')`, "imported_daily")).toBe(2);
    // People age out with their last signed-in event, traits with the identify that set them.
    expect(await count("1", "person_aliases")).toBe(1);
    expect(await count("visitor_id = 'new'", "person_aliases")).toBe(1);
    expect(await count("1", "person_properties")).toBe(0);

    const again = await runRetention({ sites: store, purger, policy, now: NOW });
    expect(again).toMatchObject({ status: "done", orphans: { sites: 0 } });
    if (again.status === "done") expect(again.retention.map((g) => g.rows)).toEqual([0, 0]);
  });

  it("deletes every event of a site at once", async () => {
    await purger.deleteSites([ids.big]);
    await settled();
    expect(await count(`site_id = '${ids.big}'`)).toBe(0);
    expect(await count(`site_id = '${ids.big}'`, "imported_daily")).toBe(0);
    expect(await count()).toBe(1);
    await purger.deleteSites([ids.small]);
    await settled();
    expect(await count("1", "person_aliases")).toBe(0);
  });
});
