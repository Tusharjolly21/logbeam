import { readFileSync } from "node:fs";
import { createClient, type ClickHouseClient } from "@clickhouse/client-web";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClickHouseActivity, MemoryActivity, type ActivityEvent } from "./activity";

/**
 * Runs the health job's ClickHouse reads on a throwaway ClickHouse and checks they agree with MemoryActivity on the
 * same events, in their own database so they can run next to the other parity tests:
 *
 *   CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
 *
 * CI sets it (a ClickHouse service in .github/workflows/ci.yml); skipped locally when it is not set.
 */
const url = process.env.CLICKHOUSE_PARITY_URL;
const DB = "logbeam_site_health_test";
const NOW = new Date("2026-12-09T16:00:00Z");
const HOUR = 3_600_000;

const events: ActivityEvent[] = [
  // s1: busy for days, stopped two hours ago. Includes events right on the window edges.
  // Every two events share a session; every tenth event has none (a visit of its own).
  ...Array.from({ length: 8 * 24 * 4 }, (_, i) => ({
    site_id: "s1",
    ts: new Date(NOW.getTime() - 2 * HOUR - i * 15 * 60_000).toISOString(),
    type: i % 5 === 0 ? "event" : "pageview",
    session_id: i % 10 === 9 ? "" : `sess-${Math.floor(i / 2)}`,
  })),
  { site_id: "s1", ts: new Date(NOW.getTime() - 3 * HOUR).toISOString(), type: "identify" },
  { site_id: "s1", ts: new Date(NOW.getTime() - 3 * HOUR).toISOString(), type: "vitals" },
  // s2: one visit nine days ago (outside the window), one an hour ago.
  { site_id: "s2", ts: new Date(NOW.getTime() - 9 * 24 * HOUR).toISOString(), type: "pageview" },
  { site_id: "s2", ts: new Date(NOW.getTime() - HOUR).toISOString(), type: "pageview" },
];

describe.skipIf(!url)("site health activity on ClickHouse", () => {
  let admin: ClickHouseClient;
  let ch: ClickHouseActivity;
  const mem = MemoryActivity.of(events);

  beforeAll(async () => {
    admin = createClient({ url, database: "default" });
    await admin.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    const ddl = readFileSync(new URL("../../../../db/clickhouse/001_events.sql", import.meta.url), "utf8")
      .replaceAll("logbeam.", `${DB}.`)
      .replace("DATABASE IF NOT EXISTS logbeam", `DATABASE IF NOT EXISTS ${DB}`);
    for (const stmt of ddl.split(";").map((s) => s.trim()).filter((s) => s.replace(/^--.*$/gm, "").trim())) await admin.command({ query: stmt });
    await admin.insert({
      table: `${DB}.events`,
      format: "JSONEachRow",
      clickhouse_settings: { date_time_input_format: "best_effort" },
      values: events.map((e, n) => ({
        event_id: `e-${n}`, site_id: e.site_id, ts: e.ts.replace("T", " ").replace("Z", ""), type: e.type, name: "", host: "x", path: "/",
        referrer: "", utm: {}, country: "", visitor_id: "v", session_id: e.session_id ?? "", user_id: "", props: "{}",
      })),
    });
    ch = new ClickHouseActivity(createClient({ url, database: DB }));
  }, 60_000);

  afterAll(async () => {
    await admin?.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    await admin?.close();
  });

  const byId = <T extends { siteId: string }>(xs: T[]) => [...xs].sort((a, b) => a.siteId.localeCompare(b.siteId));

  it("finds the same sites, first and last visits and counts", async () => {
    const since = new Date(NOW.getTime() - 8 * 24 * HOUR);
    const got = byId(await ch.recent(since, NOW));
    expect(got).toEqual(byId(await mem.recent(since, NOW)));
    expect(got.map((a) => a.siteId)).toEqual(["s1", "s2"]);
  });

  it("counts visits per earlier day in the same clock span the same way", async () => {
    const start = new Date(NOW.getTime() - 2 * HOUR);
    for (const [length, days] of [[2 * HOUR, 1], [2 * HOUR, 3], [2 * HOUR, 7], [24 * HOUR, 7], [30 * 60_000, 5]] as const) {
      const got = await ch.visitsByDay("s1", start, length, days);
      expect(got).toEqual(await mem.visitsByDay("s1", start, length, days));
      expect(got).toHaveLength(days);
    }
    // Two hours a day at four events an hour, mostly two to a session: fewer visits than the eight events a day.
    for (const n of await ch.visitsByDay("s1", start, 2 * HOUR, 7)) {
      expect(n).toBeGreaterThanOrEqual(4);
      expect(n).toBeLessThan(8);
    }
  });
});
