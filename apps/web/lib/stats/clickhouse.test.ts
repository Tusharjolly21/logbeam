import { describe, expect, it } from "vitest";
import type { ClickHouseClient } from "@clickhouse/client";
import { resolveRange } from "../range";
import { ClickHouseStats } from "./clickhouse";

function fakeClient(result: unknown[]) {
  const calls: { query: string; query_params: Record<string, unknown> }[] = [];
  const client = {
    query: async (args: { query: string; query_params: Record<string, unknown> }) => {
      calls.push(args);
      return { json: async () => result };
    },
  } as unknown as ClickHouseClient;
  return { client, calls };
}

const now = new Date("2026-12-04T15:30:00Z");
const range = resolveRange({ range: "7d" }, now);

describe("ClickHouseStats", () => {
  it("binds site and range as parameters, never into the SQL text", async () => {
    const { client, calls } = fakeClient([{ pageviews: "12", visitors: "5" }]);
    const s = await new ClickHouseStats(client).summary("site'; DROP TABLE x", range);
    expect(s).toEqual({ pageviews: 12, visitors: 5 });
    expect(calls[0]!.query).not.toContain("DROP");
    expect(calls[0]!.query).toContain("type = 'pageview'");
    expect(calls[0]!.query).not.toMatch(/\bFINAL\b/);
    expect(calls[0]!.query_params).toEqual({
      site: "site'; DROP TABLE x",
      start: "2026-11-28 00:00:00.000",
      end: "2026-12-05 00:00:00.000",
    });
  });

  it("fills missing days in the series", async () => {
    const { client } = fakeClient([{ t: "2026-12-02T00:00:00Z", pageviews: "7", visitors: "3" }]);
    const s = await new ClickHouseStats(client).series("s1", range, now);
    expect(s).toHaveLength(7);
    expect(s[4]).toEqual({ t: "2026-12-02T00:00:00.000Z", pageviews: 7, visitors: 3 });
    expect(s[0]!.pageviews).toBe(0);
  });

  it("passes the limit as a parameter for breakdowns", async () => {
    const { client, calls } = fakeClient([{ key: "/", pageviews: "3", visitors: "2" }]);
    expect(await new ClickHouseStats(client).topPages("s1", range, 10)).toEqual([{ key: "/", pageviews: 3, visitors: 2 }]);
    expect(calls[0]!.query_params.limit).toBe(10);
    expect(calls[0]!.query).toContain("path AS key");
  });

  it("counts referrers by each visitor's entry source", async () => {
    const { client, calls } = fakeClient([{ key: "www.google.com", pageviews: "4", visitors: "2" }]);
    expect(await new ClickHouseStats(client).topReferrers("s1", range, 5)).toEqual([{ key: "www.google.com", pageviews: 4, visitors: 2 }]);
    expect(calls[0]!.query).toContain("argMin(if(referrer = host, '', referrer), ts)");
  });
});
