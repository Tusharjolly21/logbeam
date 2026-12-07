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
  const reader = createAnalyticsReader(new MemoryStats(EVENTS), () => now);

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
      reader: createAnalyticsReader(new MemoryStats(EVENTS), () => now),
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
