import { createAccessTokenService, createMemoryTokenStore } from "@logbeam/access-tokens";
import { createMemoryStore } from "@logbeam/auth";
import { createMcpHandler } from "@logbeam/mcp";
import { createMemorySiteStore } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import {
  createAnalyticsReader,
  createAnalyticsWriter,
  createAuthenticator,
  createSiteCatalog,
  createWorkspaceDirectory,
  LIVE_PAGE_LIMIT,
  accessLabel,
  canAdd,
  mcpUrl,
  notesApiUrl,
  parseAccess,
  parseExpiry,
  toDateRange,
} from "./mcp-core";
import { MemoryCrawlerStats } from "./crawlers/memory";
import { MemoryFunnelStore } from "./funnels/memory-store";
import { MemoryGoalStore } from "./goals/memory-store";
import { MemoryNoteStore } from "./notes/memory-store";
import { MemoryStats, type StoredEvent } from "./stats/memory";
import { MAX_FEED_LIMIT } from "./realtime/types";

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
    expect(toDateRange({ preset: "24h" }, now)).toMatchObject({ preset: "24h", interval: "hour" });
    const custom = toDateRange({ from: "2026-12-01", to: "2027-01-01" }, now);
    expect(custom.end).toEqual(new Date("2026-12-05T00:00:00Z"));
  });
});

describe("analytics reader", () => {
  const reader = createAnalyticsReader({ stats: new MemoryStats(EVENTS), goals: { list: async () => [] }, funnels: { list: async () => [] }, notes: { list: async () => [] }, now: () => now });

  it("returns the same totals the dashboard computes, with the previous period", async () => {
    const r = await reader.overview("s1", { preset: "7d" });
    expect(r.period).toEqual({ start: "2026-11-28T00:00:00.000Z", end: "2026-12-05T00:00:00.000Z", interval: "day", time_zone: "UTC" });
    expect(r.current).toEqual({ pageviews: 3, visitors: 2 });
    expect(r.previous).toEqual({ pageviews: 1, visitors: 1 });
    expect(r.series).toHaveLength(7);
  });

  it("counts the site's own days when the site has a time zone", async () => {
    const asked: string[] = [];
    const zoned = createAnalyticsReader({ stats: new MemoryStats(EVENTS), goals: { list: async () => [] }, funnels: { list: async () => [] }, notes: { list: async () => [] }, timeZoneOf: async (id) => (asked.push(id), "Asia/Kolkata"), now: () => now });
    const r = await zoned.overview("s1", { preset: "today" });
    expect(asked).toEqual(["s1"]);
    expect(r.period).toEqual({ start: "2026-12-03T18:30:00.000Z", end: "2026-12-04T18:30:00.000Z", interval: "hour", time_zone: "Asia/Kolkata" });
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
    windowDays: 1,
    createdAt: now,
  };
  const crawlers = new MemoryCrawlerStats([
    { eventId: "c1", siteId: "s1", ts: "2026-12-03T08:00:00Z", host: "example.com", path: "/docs", provider: "OpenAI", crawler: "GPTBot", purpose: "training" },
  ]);
  const reader = createAnalyticsReader({
    stats: new MemoryStats(events),
    goals: { list: async (site) => (site === "s1" ? [goal] : []) },
    funnels: { list: async (site) => (site === "s1" ? [funnel] : []) },
    notes: { list: async () => [] },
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
    const untracked = createAnalyticsReader({ stats: new MemoryStats(events), goals: { list: async () => [] }, funnels: { list: async () => [] }, notes: { list: async () => [] }, now: () => now });
    expect(await untracked.aiCrawlers("s1", week, 5)).toBeNull();
  });

  it("computes goals and funnels with the dashboard's rules", async () => {
    expect((await reader.goals("s1", week)).goals).toEqual([{ id: "g1", name: "Signed up", kind: "event", match: "signup", visitors: 2, conversions: 2 }]);
    expect((await reader.goals("s2", week)).goals).toEqual([]);
    const [f] = (await reader.funnels("s1", week)).funnels;
    expect(f!.steps.map((s) => s.visitors)).toEqual([3, 2]);
    expect(f).toMatchObject({ windowDays: 1, avgCompletionMs: expect.any(Number) });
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

describe("analytics reader, live visitors", () => {
  const base = { stats: new MemoryStats([]), goals: { list: async () => [] }, funnels: { list: async () => [] }, notes: { list: async () => [] }, now: () => now };
  const feedEvent = { id: "e1", ts: "2026-12-04T15:29:00.000Z", type: "pageview" as const, name: "", path: "/pricing", referrer: "google.com", country: "IN", device: "desktop", browser: "Chrome", visitor: "Teal Fox", visitorId: "v1" };
  const snapshot = { now: now.toISOString(), windowMinutes: 5, visitors: 2, pageviews: 3, pages: [{ path: "/pricing", visitors: 2 }], countries: [{ country: "IN", visitors: 2 }], minutes: [], feed: [{ ...feedEvent, person: { id: "p1", name: "Asha" }, visits: 4 }, { ...feedEvent, id: "e2", visitorId: "v2", visitor: "Amber Owl" }] };

  it("reads the Realtime view's snapshot with a capped feed and gives people by name only", async () => {
    const asked: unknown[] = [];
    const reader = createAnalyticsReader({ ...base, live: () => ({ snapshot: async (site, at, options) => (asked.push({ site, at, options }), snapshot) }) });
    const r = await reader.live("s1", 5_000);
    expect(asked).toEqual([{ site: "s1", at: now, options: { pageLimit: LIVE_PAGE_LIMIT, feedLimit: MAX_FEED_LIMIT } }]);
    expect(r).toMatchObject({ visitors: 2, pageviews: 3, pages: snapshot.pages, countries: snapshot.countries });
    const { id: _id, ...rest } = feedEvent;
    expect(r!.feed).toEqual([{ ...rest, person: "Asha" }, { ...rest, visitorId: "v2", visitor: "Amber Owl" }]);
  });

  it("answers null where there is no live view", async () => {
    expect(await createAnalyticsReader(base).live("s1", 10)).toBeNull();
  });
});

describe("analytics writer", () => {
  function setup() {
    const goals = new MemoryGoalStore();
    const funnels = new MemoryFunnelStore();
    const notes = new MemoryNoteStore(() => now);
    return { goals, funnels, notes, writer: createAnalyticsWriter({ goals, funnels, notes, now: () => now }) };
  }

  it("creates goals with the dashboard's rules and messages", async () => {
    const { writer, goals } = setup();
    expect(await writer.createGoal("s1", { kind: "page", match: "/pricing" })).toMatchObject({ ok: true, value: { name: "Visit /pricing", kind: "page", match: "/pricing" } });
    expect(await writer.createGoal("s1", { kind: "page", match: "/pricing", name: "Again" })).toEqual({ ok: false, error: "A goal for this already exists." });
    expect(await writer.createGoal("s1", { kind: "page", match: "pricing" })).toMatchObject({ ok: false, error: expect.stringContaining("starts with /") });
    expect(await writer.createGoal("s1", { kind: "event", match: "page_view" })).toMatchObject({ ok: false, error: expect.stringContaining("reserved") });
    expect(await goals.list("s1")).toHaveLength(1);
    expect(await goals.list("s2")).toEqual([]);
  });

  it("creates funnels from steps, checking each step like a goal", async () => {
    const { writer, funnels } = setup();
    const r = await writer.createFunnel("s1", { name: " Checkout ", steps: [{ kind: "page", match: "/pricing" }, { kind: "event", match: "purchase", name: "Paid" }] });
    expect(r).toMatchObject({ ok: true, value: { name: "Checkout", steps: [{ name: "Visit /pricing", kind: "page", match: "/pricing" }, { name: "Paid", kind: "event", match: "purchase" }] } });
    expect(await writer.createFunnel("s1", { name: "Checkout", steps: [{ kind: "page", match: "/a" }, { kind: "page", match: "/b" }] })).toEqual({ ok: false, error: "A funnel with this name already exists." });
    expect(await writer.createFunnel("s1", { name: "Bad", steps: [{ kind: "page", match: "/a" }, { kind: "page", match: "b" }] })).toMatchObject({ ok: false, error: expect.stringMatching(/^Step 2: /) });
    expect(await writer.createFunnel("s1", { name: "Twice", steps: [{ kind: "page", match: "/a" }, { kind: "page", match: "/a" }] })).toEqual({ ok: false, error: "The same step cannot come twice in a row." });
    expect(await writer.createFunnel("s1", { name: "Short", steps: [{ kind: "page", match: "/a" }] })).toMatchObject({ ok: false });
    expect(await funnels.list("s1")).toHaveLength(1);
  });

  it("adds a note on today by default and never stacks the same note twice", async () => {
    const { writer, notes } = setup();
    const first = await writer.addNote("s1", { text: "  Deployed   v2.3 " });
    expect(first).toMatchObject({ ok: true, value: { existed: false, note: { day: "2026-12-04", text: "Deployed v2.3" } } });
    const again = await writer.addNote("s1", { text: "Deployed v2.3", day: "2026-12-04" });
    expect(again).toMatchObject({ ok: true, value: { existed: true } });
    if (!first.ok || !again.ok) throw new Error("add");
    expect(again.value.note.id).toBe(first.value.note.id);
    expect(await writer.addNote("s1", { text: "Deployed v2.3", day: "2026-12-03" })).toMatchObject({ ok: true, value: { existed: false } });
    expect(await writer.addNote("s1", { text: "x", day: "2026-02-30" })).toEqual({ ok: false, error: "Pick a day." });
    expect(await notes.list("s1", "2026-12-01", "2026-12-31")).toHaveLength(2);
  });

  it("reads back the notes of a period", async () => {
    const { writer, notes } = setup();
    await writer.addNote("s1", { text: "Old", day: "2026-11-01" });
    await writer.addNote("s1", { text: "Launch", day: "2026-12-01" });
    const reader = createAnalyticsReader({ stats: new MemoryStats([]), goals: { list: async () => [] }, funnels: { list: async () => [] }, notes, now: () => now });
    expect((await reader.notes("s1", { preset: "7d" })).notes.map((n) => n.text)).toEqual(["Launch"]);
  });
});

describe("workspace directory", () => {
  it("treats viewers as read-only and former members as nobody", async () => {
    const roles: Record<string, "owner" | "admin" | "viewer"> = { u1: "owner", u2: "admin", u3: "viewer" };
    const dir = createWorkspaceDirectory(
      { listSiteIds: async () => [] },
      { findWorkspace: async (ws, user) => (roles[user] ? { id: ws, name: "W", role: roles[user]! } : null) },
    );
    expect(await Promise.all(["u1", "u2", "u3", "u4"].map((u) => dir.memberAccess("ws1", u)))).toEqual(["edit", "edit", "view", null]);
  });
});

describe("helpers", () => {
  it("parses expiry choices", () => {
    expect(parseExpiry("90")).toBe(90);
    expect(parseExpiry("never")).toBeNull();
    expect(parseExpiry("7")).toBeUndefined();
  });
  it("builds the endpoint URLs", () => {
    expect(mcpUrl({})).toBe("https://app.logbeam.io/api/mcp");
    expect(mcpUrl({ LOGBEAM_APP_URL: "http://localhost:3000/" })).toBe("http://localhost:3000/api/mcp");
    expect(notesApiUrl({ LOGBEAM_APP_URL: "http://localhost:3000/" })).toBe("http://localhost:3000/api/v1/notes");
  });
  it("names access levels and reads them from the form", () => {
    expect(parseAccess("notes")).toBe("notes");
    expect(parseAccess("admin")).toBeUndefined();
    expect(accessLabel(["analytics:write", "analytics:read"])).toBe("Read and add");
    expect(accessLabel(["notes:write"])).toBe("Notes only");
    expect(canAdd(["analytics:read"])).toBe(false);
    expect(canAdd(["notes:write"])).toBe(true);
  });
});

describe("end to end: token → /api/mcp → real query layer", () => {
  async function setup() {
    const authStore = createMemoryStore();
    await authStore.createUserWithWorkspace({ id: "u1", email: "a@b.co", emailVerifiedAt: null, passwordHash: "x" }, { id: "ws1", name: "W" });
    const siteStore = createMemorySiteStore();
    const base = { mode: "private" as const, allowedOrigins: ["https://example.com"], timezone: "UTC" };
    await siteStore.insert({ id: "s1", workspaceId: "ws1", domain: "example.com", name: "Main", publicKey: "pk1", ...base }, 10);
    await siteStore.insert({ id: "s2", workspaceId: "ws1", domain: "other.com", name: "Other", publicKey: "pk2", ...base }, 10);
    const tokens = createAccessTokenService({ store: createMemoryTokenStore(), directory: createWorkspaceDirectory(siteStore, authStore), now: () => now });
    const handler = createMcpHandler({
      auth: createAuthenticator(tokens),
      reader: createAnalyticsReader({ stats: new MemoryStats(EVENTS), goals: { list: async () => [] }, funnels: { list: async () => [] }, notes: { list: async () => [] }, now: () => now }),
      writer: createAnalyticsWriter({ goals: new MemoryGoalStore(), funnels: new MemoryFunnelStore(), notes: new MemoryNoteStore() }),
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

  it("a read and add token creates a goal that the read tools then report", async () => {
    const { handler, tokens } = await setup();
    const t = await tokens.create({ workspaceId: "ws1", userId: "u1", name: "Writer", siteIds: ["s1"], access: "write", expiresInDays: 30 });
    if (!t.ok) throw new Error(t.error);
    const made = await (await call(handler, t.secret, "create_goal", { site_id: "s1", kind: "page", match: "/pricing" })).json();
    expect(made.result.structuredContent.goal).toMatchObject({ name: "Visit /pricing", match: "/pricing" });
    const blocked = await (await call(handler, t.secret, "create_goal", { site_id: "s2", kind: "page", match: "/pricing" })).json();
    expect(blocked.result.isError).toBe(true);
  });

  it("a read token is not offered tools that add", async () => {
    const { handler, secret } = await setup();
    const r = await (await call(handler, secret, "add_note", { site_id: "s1", text: "Hi" })).json();
    expect(r.result?.isError ?? r.error).toBeTruthy();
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
