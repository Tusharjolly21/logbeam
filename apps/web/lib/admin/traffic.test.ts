import { describe, expect, it } from "vitest";
import type { ClickHouseClient } from "../clickhouse-client";
import { BY_DAY_SQL, BY_SITE_SQL, ClickHouseAdminTraffic } from "./traffic";

function fakeClient(rows: Record<string, string>[]) {
  const calls: { query: string; query_params: Record<string, string> }[] = [];
  const client = {
    query: async (q: { query: string; query_params: Record<string, string> }) => {
      calls.push(q);
      return { json: async () => rows };
    },
  } as unknown as ClickHouseClient;
  return { client, calls };
}

const FROM = new Date("2026-11-14T00:00:00Z");
const TO = new Date("2026-12-14T00:00:00Z");

describe("ClickHouse admin traffic", () => {
  it("counts only billable events, never the add-ons' measurements", () => {
    for (const sql of [BY_SITE_SQL, BY_DAY_SQL]) {
      expect(sql).toMatch(/type NOT IN \('.+'\)/);
      expect(sql).toContain("{start:DateTime64(3, 'UTC')}");
    }
  });

  it("reads each site's events, visitors and last event in the window", async () => {
    const { client, calls } = fakeClient([{ site_id: "s1", events: "42", visitors: "7", last: "2026-12-13 08:59:00.123" }]);
    expect(await new ClickHouseAdminTraffic(client).bySite(FROM, TO)).toEqual([
      { siteId: "s1", events: 42, visitors: 7, lastEventAt: new Date("2026-12-13T08:59:00.123Z") },
    ]);
    expect(calls[0]!.query_params).toEqual({ start: "2026-11-14 00:00:00.000", end: "2026-12-14 00:00:00.000" });
  });

  it("reads events per UTC day", async () => {
    const { client } = fakeClient([{ day: "2026-12-13", events: "9" }]);
    expect(await new ClickHouseAdminTraffic(client).byDay(FROM, TO)).toEqual([{ day: "2026-12-13", events: 9 }]);
  });
});
