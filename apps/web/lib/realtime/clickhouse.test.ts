import { describe, expect, it } from "vitest";
import type { ClickHouseClient } from "@clickhouse/client-web";
import { ClickHouseRealtime, fromChTs } from "./clickhouse";
import { visitorLabel } from "../journeys/label";

type Call = { query: string; query_params: Record<string, unknown> };

/** Answers each query by the first matching pattern, records every call. */
function fakeClient(answers: [RegExp, unknown[]][]) {
  const calls: Call[] = [];
  const client = {
    query: async (args: Call) => {
      calls.push(args);
      const hit = answers.find(([re]) => re.test(args.query));
      return { json: async () => hit?.[1] ?? [] };
    },
  } as unknown as ClickHouseClient;
  return { client, calls };
}

const now = new Date("2026-12-04T10:30:20Z");

describe("ClickHouseRealtime", () => {
  it("binds site and window as parameters and stays on the primary key", async () => {
    const { client, calls } = fakeClient([]);
    await new ClickHouseRealtime(client).snapshot("s'; DROP TABLE x", now);
    expect(calls).toHaveLength(5);
    for (const c of calls) {
      expect(c.query).not.toContain("DROP");
      expect(c.query).not.toMatch(/\bFINAL\b/);
      expect(c.query).toContain("site_id = {site:String}");
      expect(c.query).toContain("type IN ('pageview', 'event')");
      expect(c.query_params.site).toBe("s'; DROP TABLE x");
      expect(c.query_params.now).toBe("2026-12-04 10:30:20.000");
    }
    const totals = calls.find((c) => c.query.includes("uniqExactIf"))!;
    expect(totals.query_params.since).toBe("2026-12-04 10:25:20.000");
    const feed = calls.find((c) => c.query.includes("LIMIT 1 BY event_id"))!;
    expect(feed.query_params.since).toBe("2026-12-04 10:01:00.000");
    expect(feed.query_params.limit).toBe(50);
  });

  it("maps rows to a snapshot", async () => {
    const { client } = fakeClient([
      [/argMax\(path, ts\)/, [{ path: "/pricing", visitors: "3" }]],
      [/argMax\(country, ts\)/, [{ country: "DE", visitors: "2" }, { country: "US", visitors: "1" }]],
      [/toStartOfMinute/, [{ t: "2026-12-04T10:29:00Z", visitors: "4", pageviews: "6" }]],
      [
        /LIMIT 1 BY event_id/,
        [
          { event_id: "e1", ts: "2026-12-04 10:30:01.250", type: "event", name: "signup", host: "a.com", path: "/signup", referrer: "a.com", country: "US", device: "mobile", browser: "Safari", visitor_id: "0123456789abcdef" },
          { event_id: "e0", ts: "2026-12-04 10:29:59.000", type: "pageview", name: "page_view", host: "a.com", path: "/", referrer: "x.com", country: "", device: "", browser: "", visitor_id: "fedcba9876543210" },
        ],
      ],
      [/uniqExactIf/, [{ visitors: "5", pageviews: "9" }]],
    ]);
    const s = await new ClickHouseRealtime(client).snapshot("s1", now);
    expect(s.visitors).toBe(5);
    expect(s.pageviews).toBe(9);
    expect(s.pages).toEqual([{ path: "/pricing", visitors: 3 }]);
    expect(s.countries).toEqual([
      { country: "DE", visitors: 2 },
      { country: "US", visitors: 1 },
    ]);
    expect(s.minutes.at(-2)).toEqual({ t: "2026-12-04T10:29:00.000Z", visitors: 4, pageviews: 6 });
    expect(s.feed).toEqual([
      { id: "e1", ts: "2026-12-04T10:30:01.250Z", type: "event", name: "signup", path: "/signup", referrer: "", country: "US", device: "mobile", browser: "Safari", visitor: visitorLabel("0123456789abcdef"), visitorId: "0123456789abcdef" },
      { id: "e0", ts: "2026-12-04T10:29:59.000Z", type: "pageview", name: "", path: "/", referrer: "x.com", country: "", device: "", browser: "", visitor: visitorLabel("fedcba9876543210"), visitorId: "fedcba9876543210" },
    ]);
  });

  it("clamps limits a caller passes", async () => {
    const { client, calls } = fakeClient([]);
    await new ClickHouseRealtime(client).snapshot("s1", now, { feedLimit: 10_000, pageLimit: -3 });
    expect(calls.find((c) => c.query.includes("LIMIT 1 BY"))!.query_params.limit).toBe(200);
    expect(calls.find((c) => c.query.includes("argMax(path"))!.query_params.limit).toBe(1);
    expect(calls.find((c) => c.query.includes("argMax(country"))!.query_params.limit).toBe(50);
  });

  it("parses ClickHouse DateTime64 strings as UTC", () => {
    expect(fromChTs("2026-12-04 10:30:01.250")).toBe("2026-12-04T10:30:01.250Z");
  });
});
