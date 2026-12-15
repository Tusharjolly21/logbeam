import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { describe, expect, it, vi } from "vitest";
import { createMcpHandler, createMemoryRateLimiter, MAX_BATCH_MESSAGES, MAX_BODY_BYTES, SITE_NOT_FOUND, type AnalyticsReader } from "./index";
import { fakeAuth, fakeReader, fakeSites, fakeWriter, PRINCIPAL, SECRET, type Call } from "./fakes.test-helpers";

const URL_ = "https://app.logbeam.io/api/mcp";

function setup(overrides: { reader?: AnalyticsReader; auth?: ReturnType<typeof fakeAuth>; limiter?: ReturnType<typeof createMemoryRateLimiter>; resourceMetadataUrl?: string } = {}) {
  const calls: Call[] = [];
  const logger = { error: vi.fn() };
  const handler = createMcpHandler({ auth: overrides.auth ?? fakeAuth(), reader: overrides.reader ?? fakeReader(calls), writer: fakeWriter(), sites: fakeSites, logger, limiter: overrides.limiter, resourceMetadataUrl: overrides.resourceMetadataUrl });
  return { handler, calls, logger };
}

async function connect(handler: (r: Request) => Promise<Response>, secret = SECRET) {
  const client = new Client({ name: "test", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(URL_), {
    requestInit: { headers: { authorization: `Bearer ${secret}` } },
    fetch: (input, init) => handler(new Request(input, init)),
  });
  await client.connect(transport);
  return client;
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(URL_, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const INIT = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } };

describe("HTTP layer", () => {
  it("rejects a request without a token with 401 and a Bearer challenge", async () => {
    const { handler } = setup();
    const res = await handler(post(INIT));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("Bearer");
  });

  it("points OAuth clients at the sign-in metadata, with invalid_token only when a token was sent", async () => {
    const { handler } = setup({ resourceMetadataUrl: "https://logbeam.io/.well-known/oauth-protected-resource/api/mcp" });
    const none = (await handler(post(INIT))).headers.get("www-authenticate");
    expect(none).toBe('Bearer realm="LogBeam", resource_metadata="https://logbeam.io/.well-known/oauth-protected-resource/api/mcp", scope="analytics:read"');
    const bad = (await handler(post(INIT, { authorization: "Bearer lb_oat_nope" }))).headers.get("www-authenticate");
    expect(bad).toContain('error="invalid_token"');
  });

  it("rejects an unknown token", async () => {
    const { handler } = setup();
    expect((await handler(post(INIT, { authorization: "Bearer lb_at_nope" }))).status).toBe(401);
    expect((await handler(post(INIT, { authorization: `Basic ${SECRET}` }))).status).toBe(401);
  });

  it("rejects a token that has no scope left", async () => {
    const { handler } = setup({ auth: fakeAuth({ ...PRINCIPAL, scopes: [] }) });
    expect((await handler(post(INIT, { authorization: `Bearer ${SECRET}` }))).status).toBe(403);
  });

  it("only accepts POST", async () => {
    const { handler } = setup();
    const res = await handler(new Request(URL_, { method: "GET", headers: { authorization: `Bearer ${SECRET}` } }));
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });

  it("rate limits per token", async () => {
    const { handler } = setup({ limiter: createMemoryRateLimiter(2, 60_000, () => 0) });
    const auth = { authorization: `Bearer ${SECRET}` };
    expect((await handler(post(INIT, auth))).status).toBe(200);
    expect((await handler(post(INIT, auth))).status).toBe(200);
    const res = await handler(post(INIT, auth));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
  });

  it("rejects oversized and malformed bodies", async () => {
    const { handler } = setup();
    const auth = { authorization: `Bearer ${SECRET}` };
    expect((await handler(post("x".repeat(MAX_BODY_BYTES + 1), auth))).status).toBe(413);
    expect((await handler(post("{not json", auth))).status).toBe(400);
  });

  it("refuses a chunked body past the cap without reading all of it", async () => {
    const { handler } = setup();
    let pulls = 0;
    const chunk = new TextEncoder().encode("x".repeat(16 * 1024));
    const body = new ReadableStream<Uint8Array>({ pull: (c) => void (pulls++ < 10_000 ? c.enqueue(chunk) : c.close()) });
    const req = new Request(URL_, { method: "POST", body, duplex: "half", headers: { authorization: `Bearer ${SECRET}`, "content-type": "application/json", accept: "application/json, text/event-stream" } } as RequestInit);
    expect((await handler(req)).status).toBe(413);
    expect(pulls).toBeLessThan(10);
  });

  it("counts every message of a JSON-RPC batch toward the rate limit", async () => {
    const auth = { authorization: `Bearer ${SECRET}` };
    const ping = (id: number) => ({ jsonrpc: "2.0", id, method: "ping" });
    const { handler } = setup({ limiter: createMemoryRateLimiter(5, 60_000, () => 0) });
    const res = await handler(post(JSON.stringify([1, 2, 3, 4, 5, 6].map(ping)), auth));
    expect(res.status).toBe(429);
    const big = setup().handler;
    expect((await big(post(JSON.stringify(Array.from({ length: MAX_BATCH_MESSAGES + 1 }, (_, i) => ping(i))), auth))).status).toBe(413);
  });
});

describe("tools over MCP", () => {
  it("advertises only read-only tools to a read token", async () => {
    const client = await connect(setup().handler);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "get_ai_traffic",
      "get_breakdown",
      "get_custom_events",
      "get_funnels",
      "get_goals",
      "get_google_search",
      "get_live_visitors",
      "get_notes",
      "get_recent_visitors",
      "get_revenue",
      "get_top_pages",
      "get_traffic_overview",
      "get_traffic_sources",
      "list_sites",
    ]);
    for (const t of tools) expect(t.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(client.getInstructions()).toContain("list_sites");
    expect(client.getInstructions()).toContain("Nothing here can change data.");
  });

  it("list_sites shows only the sites the token was given", async () => {
    const client = await connect(setup().handler);
    const r = await client.callTool({ name: "list_sites", arguments: {} });
    expect(r.structuredContent).toEqual({
      sites: [
        { site_id: "s1", name: "Marketing", domain: "example.com" },
        { site_id: "s2", name: "Docs", domain: "docs.example.com" },
      ],
    });
  });

  it("refuses a site outside the token's list without touching analytics", async () => {
    const { handler, calls } = setup();
    const client = await connect(handler);
    for (const site_id of ["s3", "does-not-exist"]) {
      const r = await client.callTool({ name: "get_traffic_overview", arguments: { site_id } });
      expect(r.isError).toBe(true);
      expect(r.content).toEqual([{ type: "text", text: SITE_NOT_FOUND }]);
    }
    expect(calls).toEqual([]);
  });

  it("get_traffic_overview returns totals, change and series for the default 7 days", async () => {
    const { handler, calls } = setup();
    const client = await connect(handler);
    const r = await client.callTool({ name: "get_traffic_overview", arguments: { site_id: "s1" } });
    expect(calls).toEqual([{ method: "overview", siteId: "s1", period: { preset: "7d" } }]);
    expect(r.structuredContent).toMatchObject({
      site_id: "s1",
      current: { visitors: 150, pageviews: 400 },
      previous: { visitors: 100, pageviews: 0 },
      change_percent: { visitors: 50, pageviews: null },
      series: [{ visitors: 150 }],
    });
    const noSeries = await client.callTool({ name: "get_traffic_overview", arguments: { site_id: "s1", include_series: false } });
    expect(noSeries.structuredContent).not.toHaveProperty("series");
  });

  it("passes custom day ranges through and requires both ends", async () => {
    const { handler, calls } = setup();
    const client = await connect(handler);
    await client.callTool({ name: "get_top_pages", arguments: { site_id: "s2", from: "2026-11-01", to: "2026-11-30", limit: 5 } });
    expect(calls[0]).toEqual({ method: "topPages", siteId: "s2", period: { from: "2026-11-01", to: "2026-11-30" }, limit: 5 });
    const half = await client.callTool({ name: "get_top_pages", arguments: { site_id: "s2", from: "2026-11-01" } });
    expect(half.isError).toBe(true);
  });

  it("validates inputs", async () => {
    const client = await connect(setup().handler);
    for (const args of [{ site_id: "s1", period: "1y" }, { site_id: "s1", limit: 1000 }, { site_id: "s1", from: "nov 1", to: "2026-11-30" }]) {
      const r = await client.callTool({ name: "get_top_pages", arguments: args });
      expect(r.isError).toBe(true);
    }
  });

  it("get_traffic_sources labels direct traffic and adds shares", async () => {
    const client = await connect(setup().handler);
    const r = await client.callTool({ name: "get_traffic_sources", arguments: { site_id: "s1", period: "30d" } });
    expect((r.structuredContent as { sources: unknown[] }).sources).toEqual([
      { source: "google.com", visitors: 62, pageviews: 90, visitor_share_percent: 62 },
      { source: "(direct)", visitors: 25, pageviews: 30, visitor_share_percent: 25 },
      { source: "news.ycombinator.com", visitors: 13, pageviews: 13, visitor_share_percent: 13 },
    ]);
  });

  it("hides store errors from the client and logs them", async () => {
    const reader = { ...fakeReader(), overview: async () => { throw new Error("ClickHouse password=hunter2 refused"); } };
    const { handler, logger } = setup({ reader });
    const client = await connect(handler);
    const r = await client.callTool({ name: "get_traffic_overview", arguments: { site_id: "s1" } });
    expect(r.isError).toBe(true);
    expect(JSON.stringify(r.content)).not.toContain("hunter2");
    expect(logger.error).toHaveBeenCalledWith("mcp tool failed", expect.objectContaining({ tool: "get_traffic_overview", tokenId: "tok1" }));
  });

  it("re-checks the token on every request, so revocation is immediate", async () => {
    let revoked = false;
    const auth = { verify: async (t: string) => (t === SECRET && !revoked ? PRINCIPAL : null) };
    const { handler } = setup({ auth });
    const client = await connect(handler);
    await client.callTool({ name: "list_sites", arguments: {} });
    revoked = true;
    await expect(client.callTool({ name: "list_sites", arguments: {} })).rejects.toThrow();
  });
});
