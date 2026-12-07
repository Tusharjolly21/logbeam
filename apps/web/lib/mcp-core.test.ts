import { createAccessTokenService, createMemoryTokenStore } from "@logbeam/access-tokens";
import { createMemoryStore } from "@logbeam/auth";
import { createMcpHandler } from "@logbeam/mcp";
import { createMemorySiteStore } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import {
  createAnalyticsReader,
  createAuthenticator,
  createSiteCatalog,
  createWorkspaceDirectory,
  mcpUrl,
  parseExpiry,
  toDateRange,
} from "./mcp-core";
import { MemoryCrawlerStats } from "./crawlers/memory";
import { MemoryStats, type StoredEvent } from "./stats/memory";

const now = new Date("2026-12-04T15:30:00Z");
let n = 0;
const ev = (site: string, ts: string, visitor: string, path = "/", referrer = ""): StoredEvent => ({
  event_id: `e${++n}`, site_id: site, ts, type: "pageview", name: "page_view", host: "example.com", path, referrer,
  utm: {}, country: "", device: "", browser: "", os: "", visitor_id: visitor, props: "{}",
});
const EVENTS = [
  ev("s1", "2026-12-03T10:00:00Z", "a", "/", "www.google.com"),
  ev("s1", "2026-12-03T10:05:00Z", "a", "/pricing", "example.com"),
  ev("s1", "2026-12-04T09:00:00Z", "b", "/"),
  ev("s1", "2026-11-26T09:00:00Z", "z", "/old"),
  ev("s2", "2026-12-04T09:00:00Z", "q", "/secret"),
];

describe("toDateRange", () => {
  it("uses the dashboard's presets and custom-day clamping", () => {
    expect(toDateRange({ preset: "today" }, now)).toMatchObject({ start: new Date("2026-12-04T00:00:00Z"), end: new Date("2026-12-05T00:00:00Z"), interval: "hour" });
    const custom = toDateRange({ from: "2026-12-01", to: "2027-01-01" }, now);
    expect(custom.end).toEqual(new Date("2026-12-05T00:00:00Z"));
  });
});

describe("analytics reader", () => {
  const reader = createAnalyticsReader({ stats: new MemoryStats(EVENTS), goals: { list: async () => [] }, funnels: { list: async () => [] }, now: () => now });

  it("returns the same totals the dashboard computes, with the previous period", async () => {
    const r = await reader.overview("s1", { preset: "7d" });
    expect(r.period).toEqual({ start: "2026-11-28T00:00:00.000Z", end: "2026-12-05T00:00:00.000Z", interval: "day" });
    expect(r.current).toEqual({ pageviews: 3, visitors: 2 });
    expect(r.previous).toEqual({ pageviews: 1, visitors: 1 });
    expect(r.series).toHaveLength(7);
  });

  it("breaks down pages and entry sources", async () => {
    expect((await reader.topPages("s1", { preset: "7d" }, 10)).rows).toEqual([
      { key: "/", visitors: 2, pageviews: 2 },
      { key: "/pricing", visitors: 1, pageviews: 1 },
    ]);
    expect((await reader.topSources("s1", { preset: "7d" }, 10)).rows.map((r) => r.key).sort()).toEqual(["", "www.google.com"]);
  });
});

describe("analytics reader, wider tools", () => {
  const custom = (site: string, ts: string, visitor: string, name: string, props: Record<string, unknown>): StoredEvent => ({
    ...ev(site, ts, visitor, "/signup"),
    type: "event",
    name,
    props: JSON.stringify(props),
  });
  const pay = (ts: string, visitor: string, cents: number): StoredEvent => ({
    ...ev("s1", ts, visitor),
    type: "purchase",
    name: "purchase",
    props: JSON.stringify({ amount_cents: cents, currency: "USD", order_id: `o${++n}` }),
  });
  const events = [
    ...EVENTS,
    { ...ev("s1", "2026-12-03T12:00:00Z", "c", "/", "chatgpt.com"), country: "DE" },
    custom("s1", "2026-12-03T12:01:00Z", "c", "signup", { plan: "pro" }),
    custom("s1", "2026-12-04T09:01:00Z", "b", "signup", {}),
    pay("2026-12-03T12:02:00Z", "c", 4900),
  ];
  const goal = { id: "g1", siteId: "s1", name: "Signed up", kind: "event" as const, match: "signup", createdAt: now };
  const funnel = {
    id: "f1",
    siteId: "s1",
    name: "Home to signup",
    steps: [
      { name: "Home", kind: "page" as const, match: "/" },
      { name: "Signup", kind: "event" as const, match: "signup" },
    ],
    createdAt: now,
  };
  const crawlers = new MemoryCrawlerStats([
    { eventId: "c1", siteId: "s1", ts: "2026-12-03T08:00:00Z", host: "example.com", path: "/docs", provider: "OpenAI", crawler: "GPTBot", purpose: "training" },
  ]);
  const reader = createAnalyticsReader({
    stats: new MemoryStats(events),
    goals: { list: async (site) => (site === "s1" ? [goal] : []) },
    funnels: { list: async (site) => (site === "s1" ? [funnel] : []) },
    crawlers,
    now: () => now,
  });
  const week = { preset: "7d" } as const;

  it("adds engagement to the overview", async () => {
    const r = await reader.overview("s1", week);
    expect(r.engagement.sessions).toBeGreaterThan(0);
    expect(r.previousEngagement).toMatchObject({ sessions: 1, bounces: 1 });
  });

  it("breaks down by any dimension and finds AI assistant referrals", async () => {
    expect((await reader.breakdown("s1", week, "country", 10)).rows[0]).toMatchObject({ key: "", visitors: 2 });
    const ai = await reader.aiReferrals("s1", week, 10);
    expect(ai.totalVisitors).toBe(3);
    expect(ai.rows).toEqual([{ key: "chatgpt.com", visitors: 1, pageviews: 1 }]);
  });

  it("reports AI crawlers, or null where they are not tracked", async () => {
    expect(await reader.aiCrawlers("s1", week, 5)).toMatchObject({ requests: 1, providers: ["OpenAI"], rows: [{ crawler: "GPTBot", path: "/docs" }] });
    const untracked = createAnalyticsReader({ stats: new MemoryStats(events), goals: { list: async () => [] }, funnels: { list: async () => [] }, now: () => now });
    expect(await untracked.aiCrawlers("s1", week, 5)).toBeNull();
  });

  it("computes goals and funnels with the dashboard's rules", async () => {
    expect((await reader.goals("s1", week)).goals).toEqual([{ id: "g1", name: "Signed up", kind: "event", match: "signup", visitors: 2, conversions: 2 }]);
    expect((await reader.goals("s2", week)).goals).toEqual([]);
    expect((await reader.funnels("s1", week)).funnels[0]!.steps.map((s) => s.visitors)).toEqual([3, 2]);
  });

  it("drills into custom events", async () => {
    expect((await reader.events("s1", week, 10)).rows).toEqual([{ key: "signup", events: 2, visitors: 2 }]);
    expect((await reader.eventPropertyKeys("s1", week, "signup", 10)).keys).toEqual(["plan"]);
    expect((await reader.eventPropertyValues("s1", week, "signup", "plan", 10)).rows.map((r) => r.key).sort()).toEqual(["", "pro"]);
  });

  it("reads revenue with attribution and lists visitors", async () => {
    const r = await reader.revenue("s1", week, "source", 10);
    expect(r.current).toMatchObject({ currency: "USD", netCents: 4900, purchases: 1, payingCustomers: 1 });
    expect(r.previous.currency).toBe("");
    expect(r.attribution).toEqual([{ key: "chatgpt.com", revenueCents: 4900, purchases: 1, customers: 1 }]);
    const v = await reader.visitors("s1", week, 2);
    expect(v.visitors).toHaveLength(2);
    expect(v.visitors[0]!.visitorId).toBe("b");
  });
});

describe("helpers", () => {
  it("parses expiry choices", () => {
    expect(parseExpiry("90")).toBe(90);
    expect(parseExpiry("never")).toBeNull();
    expect(parseExpiry("7")).toBeUndefined();
  });
  it("builds the endpoint URL", () => {
    expect(mcpUrl({})).toBe("https://app.logbeam.io/api/mcp");
    expect(mcpUrl({ LOGBEAM_APP_URL: "http://localhost:3000/" })).toBe("http://localhost:3000/api/mcp");
  });
});

describe("end to end: token → /api/mcp → real query layer", () => {
  async function setup() {
    const authStore = createMemoryStore();
    await authStore.createUserWithWorkspace({ id: "u1", email: "a@b.co", emailVerifiedAt: null, passwordHash: "x" }, { id: "ws1", name: "W" });
    const siteStore = createMemorySiteStore();
    const base = { mode: "private" as const, allowedOrigins: ["https://example.com"] };
    await siteStore.insert({ id: "s1", workspaceId: "ws1", domain: "example.com", name: "Main", publicKey: "pk1", ...base }, 10);
    await siteStore.insert({ id: "s2", workspaceId: "ws1", domain: "other.com", name: "Other", publicKey: "pk2", ...base }, 10);
    const tokens = createAccessTokenService({ store: createMemoryTokenStore(), directory: createWorkspaceDirectory(siteStore, authStore), now: () => now });
    const handler = createMcpHandler({
      auth: createAuthenticator(tokens),
      reader: createAnalyticsReader({ stats: new MemoryStats(EVENTS), goals: { list: async () => [] }, funnels: { list: async () => [] }, now: () => now }),
      sites: createSiteCatalog(siteStore),
      logger: { error: () => {} },
    });
    const created = await tokens.create({ workspaceId: "ws1", userId: "u1", name: "Claude", siteIds: ["s1"], expiresInDays: 30 });
    if (!created.ok) throw new Error(created.error);
    return { handler, tokens, siteStore, secret: created.secret, tokenId: created.token.id };
  }

  const call = (handler: (r: Request) => Promise<Response>, secret: string, name: string, args: object) =>
    handler(
      new Request("http://localhost/api/mcp", {
        method: "POST",
        headers: { authorization: `Bearer ${secret}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
      }),
    );

  it("answers for the chosen site and hides the other one", async () => {
    const { handler, secret } = await setup();
    const sites = await (await call(handler, secret, "list_sites", {})).json();
    expect(sites.result.structuredContent).toEqual({ sites: [{ site_id: "s1", name: "Main", domain: "example.com" }] });

    const overview = await (await call(handler, secret, "get_traffic_overview", { site_id: "s1", include_series: false })).json();
    expect(overview.result.structuredContent).toMatchObject({ current: { visitors: 2, pageviews: 3 }, change_percent: { visitors: 100, pageviews: 200 } });

    const hidden = await (await call(handler, secret, "get_top_pages", { site_id: "s2" })).json();
    expect(hidden.result.isError).toBe(true);
    expect(JSON.stringify(hidden)).not.toContain("/secret");
  });

  it("stops answering once the token is revoked", async () => {
    const { handler, tokens, secret, tokenId } = await setup();
    expect((await call(handler, secret, "list_sites", {})).status).toBe(200);
    await tokens.revoke("ws1", tokenId);
    expect((await call(handler, secret, "list_sites", {})).status).toBe(401);
  });

  it("loses access to a site once it is deleted", async () => {
    const { handler, siteStore, secret } = await setup();
    await siteStore.delete("ws1", "s1");
    const r = await (await call(handler, secret, "get_traffic_overview", { site_id: "s1" })).json();
    expect(r.result.isError).toBe(true);
  });
});
