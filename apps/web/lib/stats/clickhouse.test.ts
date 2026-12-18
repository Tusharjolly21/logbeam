import { describe, expect, it } from "vitest";
import type { ClickHouseClient } from "@clickhouse/client-web";
import { resolveRange } from "../range";
import { ClickHouseStats } from "./clickhouse";
import { SOURCE_SQL } from "./source";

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
      tz: "UTC",
    });
  });

  it("counts days and buckets in the range's time zone, bound as a parameter", async () => {
    const { client, calls } = fakeClient([]);
    const kolkata = resolveRange({ range: "7d" }, now, "Asia/Kolkata");
    await new ClickHouseStats(client).series("s1", kolkata, now);
    expect(calls[0]!.query).toContain("toStartOfDay(ts, {tz:String})");
    expect(calls[0]!.query_params).toMatchObject({ tz: "Asia/Kolkata", start: "2026-11-27 18:30:00.000" });
  });

  it("groups long ranges by local week or month, cut to the range start, with visitors counted per day", async () => {
    const { client, calls } = fakeClient([{ t: "2026-11-29T18:30:00Z", pageviews: "7", visitors: "3" }]);
    const quarter = resolveRange({ range: "90d" }, now, "Asia/Kolkata");
    const s = await new ClickHouseStats(client).series("s1", quarter, now);
    expect(calls[0]!.query).toContain("toMonday(ts, {tz:String})");
    expect(calls[0]!.query).toContain("greatest(");
    expect(calls[0]!.query).toContain("{start:DateTime64(3, 'UTC')}");
    expect(calls[0]!.query).toMatch(/GROUP BY t, d/);
    expect(s.at(-1)).toEqual({ t: "2026-11-29T18:30:00.000Z", pageviews: 7, visitors: 3 });
    const year = resolveRange({ range: "12m" }, now, "Asia/Kolkata");
    await new ClickHouseStats(client).series("s1", year, now);
    expect(calls[1]!.query).toContain("toStartOfMonth(ts, {tz:String})");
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
    expect(await new ClickHouseStats(client).breakdown("s1", range, "page", 10)).toEqual([{ key: "/", pageviews: 3, visitors: 2 }]);
    expect(calls[0]!.query_params.limit).toBe(10);
    expect(calls[0]!.query).toContain("path AS key");
  });

  it("counts referrers by each visitor's entry source", async () => {
    const { client, calls } = fakeClient([{ key: "www.google.com", pageviews: "4", visitors: "2" }]);
    expect(await new ClickHouseStats(client).breakdown("s1", range, "source", 5)).toEqual([{ key: "www.google.com", pageviews: 4, visitors: 2 }]);
    expect(calls[0]!.query).toContain(`argMin(${SOURCE_SQL}, ts)`);
    // A return from a payment checkout is never a source.
    expect(calls[0]!.query).toContain("'checkout.dodopayments.com'");
  });

  it.each([
    ["utm_source", "argMin(utm['utm_source'], ts)"],
    ["utm_medium", "argMin(utm['utm_medium'], ts)"],
    ["utm_campaign", "argMin(utm['utm_campaign'], ts)"],
    ["device", "device AS key"],
    ["browser", "browser AS key"],
    ["os", "os AS key"],
    ["country", "country AS key"],
    ["hostname", "host AS key"],
    ["entry_page", "argMin(path, ts)"],
    ["exit_page", "argMax(path, ts)"],
  ] as const)("groups %s with %s", async (dimension, sql) => {
    const { client, calls } = fakeClient([]);
    await new ClickHouseStats(client).breakdown("s1", range, dimension, 10);
    expect(calls[0]!.query).toContain(sql);
    expect(calls[0]!.query).toContain("type = 'pageview'");
  });

  it("binds the AI assistant hosts as a parameter and keeps only matching entry referrers", async () => {
    const { client, calls } = fakeClient([{ key: "chatgpt.com", pageviews: "4", visitors: "3" }]);
    expect(await new ClickHouseStats(client).breakdown("s1", range, "ai_source", 5)).toEqual([{ key: "chatgpt.com", pageviews: 4, visitors: 3 }]);
    const { query, query_params } = calls[0]!;
    expect(query).toContain(`argMin(${SOURCE_SQL}, ts)`);
    expect(query).toContain("{ai:Array(String)}");
    expect(query_params.ai).toContain("chatgpt.com");
    expect(query_params.limit).toBe(5);
  });

  it("counts custom events by name with the event type filter", async () => {
    const { client, calls } = fakeClient([{ key: "signup", events: "9", visitors: "7" }]);
    expect(await new ClickHouseStats(client).eventNames("s1", range, 20)).toEqual([{ key: "signup", events: 9, visitors: 7 }]);
    expect(calls[0]!.query).toContain("type = 'event'");
    expect(calls[0]!.query).toContain("name AS key");
    expect(calls[0]!.query_params.limit).toBe(20);
  });

  it("binds event name and property as parameters", async () => {
    const { client, calls } = fakeClient([{ key: "pro", events: "2", visitors: "2" }]);
    const name = "x') OR 1=1 --";
    expect(await new ClickHouseStats(client).eventProperty("s1", range, name, "plan'", 10)).toEqual([{ key: "pro", events: 2, visitors: 2 }]);
    expect(calls[0]!.query).not.toContain("OR 1=1");
    expect(calls[0]!.query).toContain("name = {name:String}");
    expect(calls[0]!.query).toContain("JSONExtractString(props, {prop:String})");
    expect(calls[0]!.query_params).toMatchObject({ name, prop: "plan'", limit: 10 });
  });

  it("lists property keys of one event", async () => {
    const { client, calls } = fakeClient([{ key: "plan" }, { key: "seats" }]);
    expect(await new ClickHouseStats(client).eventPropertyKeys("s1", range, "signup", 10)).toEqual(["plan", "seats"]);
    expect(calls[0]!.query).toContain("JSONExtractKeys(props)");
    expect(calls[0]!.query_params).toMatchObject({ name: "signup" });
  });

  it("computes every goal in one query with patterns and names bound as parameters", async () => {
    const { client, calls } = fakeClient([{ v0: "3", c0: "5", v1: "2", c1: "2" }]);
    const goals = [
      { kind: "page" as const, match: "/blog/*" },
      { kind: "event" as const, match: "signup' OR 1=1" },
    ];
    expect(await new ClickHouseStats(client).goalConversions("s1", range, goals)).toEqual([
      { visitors: 3, conversions: 5 },
      { visitors: 2, conversions: 2 },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.query).toContain("match(path, {g0:String})");
    expect(calls[0]!.query).toContain("name = {g1:String}");
    expect(calls[0]!.query).not.toContain("OR 1=1");
    expect(calls[0]!.query_params).toMatchObject({ g0: "^/blog/[^/]*$", g1: "signup' OR 1=1" });
  });

  it("skips the query when there are no goals", async () => {
    const { client, calls } = fakeClient([]);
    expect(await new ClickHouseStats(client).goalConversions("s1", range, [])).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("folds each visitor-day into a funnel level and turns levels into visitors per step", async () => {
    const { client, calls } = fakeClient([
      { level: "1", visitors: "6", done_ms: "0", done_n: "0" },
      { level: "3", visitors: "2", done_ms: "300000", done_n: "2" },
    ]);
    const steps = [
      { kind: "page" as const, match: "/pricing" },
      { kind: "page" as const, match: "/signup" },
      { kind: "event" as const, match: "signup" },
    ];
    expect(await new ClickHouseStats(client).funnel("s1", range, steps)).toEqual({ reached: [8, 2, 2], avgCompletionMs: 150_000 });
    expect(calls[0]!.query).toContain("arrayFold(");
    expect(calls[0]!.query).toContain("toUInt8((type = 'pageview' AND match(path, {g0:String})))");
    expect(calls[0]!.query).toContain("GROUP BY visitor_id, toDate(ts, {tz:String})");
    expect(calls[0]!.query_params).toMatchObject({ g0: "^/pricing$", g1: "^/signup$", g2: "signup", window_ms: 86_400_000 });
  });

  it("follows a visitor across days when the window is longer than one", async () => {
    const { client, calls } = fakeClient([]);
    const steps = [
      { kind: "page" as const, match: "/a" },
      { kind: "page" as const, match: "/b" },
    ];
    expect(await new ClickHouseStats(client).funnel("s1", range, steps, 7)).toEqual({ reached: [0, 0], avgCompletionMs: null });
    expect(calls[0]!.query).toMatch(/GROUP BY visitor_id\s*\)/);
    expect(calls[0]!.query_params).toMatchObject({ window_ms: 7 * 86_400_000 });
  });

  it("derives sessions in one query and reads bounces and the lower median", async () => {
    const { client, calls } = fakeClient([{ sessions: "10", bounces: "4", timed: "6", median: "47.0" }]);
    expect(await new ClickHouseStats(client).engagement("s1", range)).toEqual({ sessions: 10, bounces: 4, medianDurationSeconds: 47 });
    const q = calls[0]!.query;
    expect(q).toContain("type IN ('pageview', 'event')");
    expect(q).toContain("quantileExactLowIf(0.5)");
    expect(q).toContain("toDate(ts, {tz:String}) AS d");
    expect(q).toContain("PARTITION BY visitor_id, d ORDER BY ts, event_id");
    // ClickHouse leaves query parameters inside a window definition unset, so none may appear there.
    expect(q).not.toMatch(/OVER \([^)]*\{/);
    expect(q).toContain("> 1800000");
    expect(q).not.toMatch(/\bFINAL\b/);
    expect(calls[0]!.query_params).toMatchObject({ site: "s1" });
  });

  it("reports no duration when no session has two events", async () => {
    const { client } = fakeClient([{ sessions: "3", bounces: "3", timed: "0", median: "nan" }]);
    expect(await new ClickHouseStats(client).engagement("s1", range)).toEqual({ sessions: 3, bounces: 3, medianDurationSeconds: null });
  });

  it("treats an empty result as no sessions", async () => {
    const { client } = fakeClient([]);
    expect(await new ClickHouseStats(client).engagement("s1", range)).toEqual({ sessions: 0, bounces: 0, medianDurationSeconds: null });
  });

  it("sums daily-unique visitors per local weekday and hour and averages them", async () => {
    const { client, calls } = fakeClient([
      { weekday: "1", hour: "9", visitors: "10" },
      { weekday: "6", hour: "23", visitors: "3" },
    ]);
    const t = await new ClickHouseStats(client).activeTimes("s1", now, "Asia/Kolkata");
    expect(t.cells[1]![9]).toBe(2.5);
    expect(t.cells[6]![23]).toBe(0.8);
    expect(t.timeZone).toBe("Asia/Kolkata");
    const { query, query_params } = calls[0]!;
    expect(query).toContain("toTimeZone(ts, {tz:String})");
    expect(query).toContain("type IN ('pageview', 'event')");
    expect(query_params).toEqual({ site: "s1", tz: "Asia/Kolkata", start: "2026-11-06 18:30:00.000", end: "2026-12-04 18:30:00.000" });
  });

  it("lists visitors with parameters for paging and converts epoch milliseconds to ISO", async () => {
    const { client, calls } = fakeClient([
      {
        visitor_id: "v1", first_seen: "1796374800000", last_seen: "1796374860000", pageviews: "2", events: "1",
        entry_path: "/", entry_referrer: "www.bing.com", country: "IN", device: "desktop", browser: "Chrome", os: "macOS",
      },
    ]);
    const [row] = await new ClickHouseStats(client).visitors("s1", range, 25, 50);
    expect(row).toEqual({
      visitorId: "v1", firstSeen: "2026-12-04T09:00:00.000Z", lastSeen: "2026-12-04T09:01:00.000Z", pageviews: 2, events: 1,
      entryPath: "/", entryReferrer: "www.bing.com", country: "IN", device: "desktop", browser: "Chrome", os: "macOS",
    });
    expect(calls[0]!.query).toContain("GROUP BY visitor_id");
    // Where they are now (the latest event that says), as the live feed and the profile show it.
    expect(calls[0]!.query).toContain("argMaxIf(country, ts, country != '') AS country");
    expect(calls[0]!.query).not.toContain("argMin(country");
    expect(calls[0]!.query_params).toMatchObject({ limit: 25, offset: 50, site: "s1" });
  });

  it("filters visitors by goal with the pattern bound as a parameter", async () => {
    const { client, calls } = fakeClient([]);
    await new ClickHouseStats(client).visitors("s1", range, 25, 0, { goal: { kind: "page", match: "/blog/*'" } });
    expect(calls[0]!.query).toMatch(/GROUP BY visitor_id\s+HAVING countIf\(\(type = 'pageview' AND match\(path, \{g0:String\}\)\)\) > 0/);
    expect(calls[0]!.query).not.toContain("/blog/");
    expect(calls[0]!.query_params).toMatchObject({ g0: expect.stringContaining("^/blog/") });
    const { client: plain, calls: plainCalls } = fakeClient([]);
    await new ClickHouseStats(plain).visitors("s1", range, 25, 0);
    expect(plainCalls[0]!.query).not.toContain("HAVING");
  });

  it.each([
    ["recent", "ORDER BY max(ts) DESC, visitor_id ASC"],
    ["new", "ORDER BY min(ts) DESC, max(ts) DESC, visitor_id ASC"],
    ["pageviews", "ORDER BY pageviews DESC, max(ts) DESC, visitor_id ASC"],
    ["events", "ORDER BY events DESC, max(ts) DESC, visitor_id ASC"],
  ] as const)("orders visitors by %s", async (sort, order) => {
    const { client, calls } = fakeClient([]);
    await new ClickHouseStats(client).visitors("s1", range, 25, 0, { sort });
    expect(calls[0]!.query).toContain(order);
  });

  it("reads one visitor's events with the id bound as a parameter", async () => {
    const { client, calls } = fakeClient([
      { event_id: "e1", ts_ms: "1796374800000", type: "event", name: "signup", host: "example.com", path: "/", referrer: "", country: "", device: "", browser: "", os: "", props: '{"plan":"pro"}' },
    ]);
    const [e] = await new ClickHouseStats(client).visitorEvents("s1", "v'1", new Date("2026-12-01T00:00:00Z"), new Date("2026-12-05T00:00:00Z"), 100);
    expect(e).toMatchObject({ id: "e1", ts: "2026-12-04T09:00:00.000Z", type: "event", name: "signup", props: { plan: "pro" } });
    expect(calls[0]!.query).not.toContain("v'1");
    expect(calls[0]!.query_params).toMatchObject({ visitor: "v'1", limit: 100, start: "2026-12-01 00:00:00.000", end: "2026-12-05 00:00:00.000" });
  });

  it("reads one visitor's purchases oldest first with the id bound as a parameter", async () => {
    const { client, calls } = fakeClient([{ event_id: "p1", visitor_id: "v'1", customer: "u1", ts_ms: "1796374800000", amount: "4900", currency: "USD", order_id: "o1", payer_name: "Ada", payer_email: "", charged_amount: "0", charged_currency: "" }]);
    const rows = await new ClickHouseStats(client).visitorPurchases("s1", "v'1", new Date("2026-12-01T00:00:00Z"), new Date("2026-12-05T00:00:00Z"), 1);
    expect(rows).toEqual([{ eventId: "p1", visitorId: "v'1", customer: "u1", ts: "2026-12-04T09:00:00.000Z", amountCents: 4900, currency: "USD", orderId: "o1", payer: { name: "Ada", email: "" }, charged: null }]);
    expect(calls[0]!.query).not.toContain("v'1");
    expect(calls[0]!.query).toContain("type = 'purchase'");
    expect(calls[0]!.query).toContain("ORDER BY ts ASC, event_id ASC");
    expect(calls[0]!.query_params).toMatchObject({ site: "s1", visitor: "v'1", limit: 1, start: "2026-12-01 00:00:00.000", end: "2026-12-05 00:00:00.000" });
  });

  it("binds filter values and property names as parameters, never in the SQL text", async () => {
    const { client, calls } = fakeClient([{ pageviews: "1", visitors: "1" }]);
    const evil = "x' OR 1=1 --";
    await new ClickHouseStats(client).summary("s1", range, [
      { dimension: "country", op: "is_not", value: evil },
      { dimension: "prop", property: "plan", op: "is_not", value: evil },
      { dimension: "prop", property: "seats", op: "contains", value: "3" },
    ]);
    const { query, query_params } = calls[0]!;
    expect(query).not.toContain(evil);
    expect(query).not.toContain("plan");
    expect(query_params).toMatchObject({ fv0: evil, fv1: evil, fp1: "plan", fv2: "3", fp2: "seats" });
    // Dimension filters pick visits by their page views; property filters by all their events.
    expect(query).toContain("country != {fv0:String}");
    expect(query).toContain("type IN ('pageview', 'event')");
    // "is not" on a property keeps visits with no matching event.
    expect(query).toContain("JSONExtractRaw(props, {fp1:String})) = {fv1:String}) = 0");
    expect(query).toContain("positionCaseInsensitiveUTF8(if(JSONType(props, {fp2:String})");
    expect(query).toContain("{fv2:String}) > 0) > 0");
  });
});
