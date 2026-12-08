import { createMemoryRateLimiter, type Principal } from "@logbeam/mcp";
import { describe, expect, it, vi } from "vitest";
import { createAnalyticsReader, type FilteredAnalyticsReader } from "./mcp-core";
import { createStatsApi, snake } from "./stats-api";
import { MemoryStats, type StoredEvent } from "./stats/memory";

const now = new Date("2026-12-04T15:30:00Z");
let n = 0;
const ev = (site: string, ts: string, visitor: string, path = "/", { referrer = "", country = "", type = "pageview", name = "page_view", props = "{}" } = {}): StoredEvent => ({
  event_id: `e${++n}`, site_id: site, ts, type, name, host: "example.com", path, referrer,
  utm: {}, country, device: "desktop", browser: "Firefox", os: "Linux", visitor_id: visitor, props,
});
const EVENTS = [
  ev("s1", "2026-12-03T10:00:00Z", "a", "/", { referrer: "www.google.com", country: "IN" }),
  ev("s1", "2026-12-03T10:05:00Z", "a", "/pricing", { country: "IN" }),
  ev("s1", "2026-12-03T10:06:00Z", "a", "/pricing", { country: "IN", type: "event", name: "signup", props: '{"plan":"pro"}' }),
  ev("s1", "2026-12-04T09:00:00Z", "b", "/", { country: "US" }),
  ev("s1", "2026-11-26T09:00:00Z", "z", "/old", { country: "US" }),
  ev("s2", "2026-12-04T09:00:00Z", "q", "/secret"),
];

const TOKENS: Record<string, Principal> = {
  one: { tokenId: "t1", workspaceId: "ws1", siteIds: ["s1"], scopes: ["analytics:read"] },
  many: { tokenId: "t2", workspaceId: "ws1", siteIds: ["s1", "s2"], scopes: ["analytics:read", "analytics:write"] },
  notes: { tokenId: "t3", workspaceId: "ws1", siteIds: ["s1"], scopes: ["notes:write"] },
};

function setup({ limit = 600, reader }: { limit?: number; reader?: FilteredAnalyticsReader } = {}) {
  const logger = { error: vi.fn() };
  const api = createStatsApi({
    auth: { verify: async (s) => TOKENS[s] ?? null },
    reader:
      reader ??
      createAnalyticsReader({
        stats: new MemoryStats(EVENTS),
        goals: { list: async () => [{ id: "g1", siteId: "s1", name: "Signed up", kind: "event", match: "signup", createdAt: now }] },
        funnels: { list: async () => [] },
        notes: { list: async () => [] },
        now: () => now,
      }),
    sites: { listForWorkspace: async () => [{ id: "s1", name: "One", domain: "one.com" }, { id: "s2", name: "Two", domain: "two.com" }, { id: "s3", name: "Three", domain: "three.com" }] },
    limiter: createMemoryRateLimiter(limit),
    logger,
  });
  const get = async (path: string, token: string | null = "one", method = "GET") => {
    const url = new URL(`https://app.logbeam.io/api/v1/${path}`);
    const report = url.pathname.split("/").pop()!;
    const res = await api(new Request(url, { method, headers: token ? { authorization: `Bearer ${token}` } : {} }), report);
    return { status: res.status, body: (await res.json()) as Record<string, any>, headers: res.headers };
  };
  return { get, logger };
}

describe("Stats API", () => {
  it("lists only the sites the token can see", async () => {
    const { get } = setup();
    expect((await get("sites")).body).toEqual({ sites: [{ id: "s1", name: "One", domain: "one.com" }] });
    expect((await get("sites", "many")).body.sites.map((s: { id: string }) => s.id)).toEqual(["s1", "s2"]);
  });

  it("answers the overview with the previous period, visit metrics and a series", async () => {
    const { get } = setup();
    const { status, body } = await get("stats/overview?period=7d");
    expect(status).toBe(200);
    expect(body.site_id).toBe("s1");
    expect(body.period).toMatchObject({ interval: "day", time_zone: "UTC" });
    expect(body.results.visitors).toEqual({ value: 2, previous: 1, change: 100 });
    expect(body.results.pageviews).toEqual({ value: 3, previous: 1, change: 200 });
    expect(body.results.visits.value).toBe(2);
    expect(body.results.bounce_rate).toEqual({ value: 50, previous: 100 });
    expect(body.results.visit_duration_seconds.value).toBe(360);
    expect(body.series).toHaveLength(7);
    expect(body.series.at(-1)).toMatchObject({ visitors: 1, pageviews: 1 });
  });

  it("applies the dashboard's filters", async () => {
    const { get } = setup();
    const india = await get("stats/overview?period=7d&f_country=IN");
    expect(india.body.results.visitors.value).toBe(1);
    const notIndia = await get("stats/breakdown?dimension=page&period=7d&fn_country=IN");
    expect(notIndia.body.rows).toEqual([{ value: "/", visitors: 1, pageviews: 1 }]);
    const contains = await get("stats/breakdown?dimension=page&period=7d&fc_page=pric");
    expect(contains.body.rows).toEqual([{ value: "/pricing", visitors: 1, pageviews: 1 }]);
  });

  it("refuses filters it does not understand instead of answering unfiltered numbers", async () => {
    const { get } = setup();
    const typo = await get("stats/overview?f_countries=IN");
    expect(typo.status).toBe(400);
    expect(typo.body.error).toMatch(/Unknown filter f_countries/);
    expect((await get("stats/overview?fc_page=%20")).status).toBe(400);
    expect((await get("stats/goals?f_country=IN")).status).toBe(400);
    // Custom event properties are filters too; a bad property name is still refused.
    expect((await get("stats/overview?f_prop.plan=pro")).status).toBe(200);
    expect((await get("stats/overview?fnc_prop.plan=free")).status).toBe(200);
    expect((await get("stats/overview?f_prop.bad%20name=x")).status).toBe(400);
  });

  it("breaks down by any dimension, with a limit", async () => {
    const { get } = setup();
    const sources = await get("stats/breakdown?dimension=source&period=7d");
    expect(sources.body).toMatchObject({ dimension: "source", rows: [{ value: "www.google.com", visitors: 1 }, { value: "", visitors: 1 }] });
    expect((await get("stats/breakdown?dimension=page&limit=1&period=7d")).body.rows).toHaveLength(1);
    expect((await get("stats/breakdown?dimension=pages")).status).toBe(400);
    expect((await get("stats/breakdown?limit=0")).status).toBe(400);
    expect((await get("stats/breakdown?limit=101")).status).toBe(400);
  });

  it("reports goals with a conversion rate, events and their properties", async () => {
    const { get } = setup();
    const goals = await get("stats/goals?period=7d");
    expect(goals.body).toMatchObject({ total_visitors: 2, goals: [{ id: "g1", name: "Signed up", visitors: 1, conversion_rate: 50 }] });
    expect((await get("stats/events?period=7d")).body.rows).toEqual([{ name: "signup", events: 1, visitors: 1 }]);
    expect((await get("stats/events?period=7d&event=signup")).body.properties).toEqual(["plan"]);
    expect((await get("stats/events?period=7d&event=signup&property=plan")).body.rows).toEqual([{ value: "pro", events: 1, visitors: 1 }]);
    expect((await get("stats/events?property=plan")).status).toBe(400);
  });

  it("lists recent visitors and funnels, in snake_case", async () => {
    const { get } = setup();
    const visitors = await get("stats/visitors?period=7d");
    expect(visitors.body.visitors[0]).toMatchObject({ visitor_id: "b", entry_path: "/", country: "US" });
    expect((await get("stats/funnels")).body).toMatchObject({ site_id: "s1", funnels: [] });
    expect((await get("stats/revenue?by=source")).status).toBe(200);
    expect((await get("stats/revenue?by=device")).status).toBe(400);
  });

  it("takes custom days and checks the period", async () => {
    const { get } = setup();
    const custom = await get("stats/overview?from=2026-12-03&to=2026-12-03");
    expect(custom.body.results.visitors.value).toBe(1);
    expect((await get("stats/overview?from=2026-12-03")).status).toBe(400);
    expect((await get("stats/overview?from=12/03/2026&to=2026-12-03")).status).toBe(400);
    expect((await get("stats/overview?period=1y")).status).toBe(400);
  });

  it("scopes every report to the token's sites", async () => {
    const { get } = setup();
    expect((await get("stats/overview?site_id=s2")).status).toBe(404);
    expect((await get("stats/overview", "many")).status).toBe(400);
    expect((await get("stats/breakdown?site_id=s2&period=7d", "many")).body.rows).toEqual([{ value: "/secret", visitors: 1, pageviews: 1 }]);
    expect((await get("stats/nope")).status).toBe(404);
  });

  it("checks the token, the method and the rate", async () => {
    expect((await setup().get("stats/overview", null)).status).toBe(401);
    expect((await setup().get("stats/overview", "bad")).status).toBe(401);
    expect((await setup().get("stats/overview", "notes")).status).toBe(403);
    expect((await setup().get("stats/overview", "one", "POST")).status).toBe(405);
    const { get } = setup({ limit: 1 });
    await get("sites");
    const limited = await get("sites");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });

  it("answers 500 without internals when a query fails", async () => {
    const broken = { overview: async () => Promise.reject(new Error("clickhouse: secret detail")) } as unknown as FilteredAnalyticsReader;
    const { get, logger } = setup({ reader: broken });
    const res = await get("stats/overview");
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret");
    expect(logger.error).toHaveBeenCalledOnce();
  });
});

describe("snake", () => {
  it("renames keys deeply and leaves values alone", () => {
    expect(snake({ totalVisitors: 1, rows: [{ entryPath: "/aB" }], n: null })).toEqual({ total_visitors: 1, rows: [{ entry_path: "/aB" }], n: null });
  });
});
