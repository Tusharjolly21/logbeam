import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { describe, expect, it, vi } from "vitest";
import { createMcpHandler, liveJourneys, LIVE_FEED_LIMIT, SITE_NOT_FOUND } from "./index";
import { fakeAuth, fakeReader, fakeSites, fakeWriter, LIVE, PRINCIPAL, SECRET, type Call } from "./fakes.test-helpers";
import type { LiveEvent } from "./ports";

async function setup(scopes = PRINCIPAL.scopes) {
  const calls: Call[] = [];
  const handler = createMcpHandler({ auth: fakeAuth({ ...PRINCIPAL, scopes }), reader: fakeReader(calls), writer: fakeWriter(), sites: fakeSites, logger: { error: vi.fn() } });
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("https://app.logbeam.io/api/mcp"), {
      requestInit: { headers: { authorization: `Bearer ${SECRET}` } },
      fetch: (input, init) => handler(new Request(input, init)),
    }),
  );
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    return { r, data: r.structuredContent as Record<string, any> };
  };
  return { calls, call, client };
}

const view = (visitorId: string, ts: string, path: string, extra: Partial<LiveEvent> = {}): LiveEvent => ({
  ts, type: "pageview", name: "", path, referrer: "", country: "US", device: "desktop", browser: "Chrome", visitor: visitorId.toUpperCase(), visitorId, ...extra,
});

describe("liveJourneys", () => {
  const now = new Date("2026-12-04T10:10:00.000Z");

  it("orders each visitor's pages oldest first and lists moves newest first", () => {
    const { journeys, moves } = liveJourneys(LIVE.feed, now, 5);
    expect(journeys.map((j) => j.visitor)).toEqual(["Teal Fox", "Amber Owl"]);
    expect(journeys[0]).toEqual({
      visitor: "Teal Fox",
      visitor_id: "v1",
      person: "Asha",
      country: "IN",
      device: "desktop",
      browser: "Chrome",
      came_from: "google.com",
      current_page: "/signup",
      last_seen: "2026-12-04T10:09:30.000Z",
      active: true,
      pages: [
        { path: "/", at: "2026-12-04T10:06:00.000Z" },
        { path: "/pricing", at: "2026-12-04T10:07:00.000Z" },
        { path: "/signup", at: "2026-12-04T10:09:00.000Z" },
      ],
      events: [{ name: "signup", at: "2026-12-04T10:09:30.000Z" }],
    });
    expect(moves).toEqual([
      { visitor: "Teal Fox", visitor_id: "v1", from: "/pricing", to: "/signup", at: "2026-12-04T10:09:00.000Z" },
      { visitor: "Teal Fox", visitor_id: "v1", from: "/", to: "/pricing", at: "2026-12-04T10:07:00.000Z" },
    ]);
  });

  it("does not count a reload as a move, and marks a visitor gone once outside the window", () => {
    const amber = liveJourneys(LIVE.feed, now, 5).journeys[1]!;
    expect(amber.pages).toEqual([{ path: "/docs", at: "2026-12-04T10:00:00.000Z" }]);
    expect(amber).toMatchObject({ active: false, country: null, came_from: null, person: null, current_page: "/docs" });
  });

  it("goes back to a page it left as a new step", () => {
    const feed = [view("a", "2026-12-04T10:03:00Z", "/"), view("a", "2026-12-04T10:02:00Z", "/blog"), view("a", "2026-12-04T10:01:00Z", "/")];
    const { journeys, moves } = liveJourneys(feed, now, 5);
    expect(journeys[0]!.pages.map((p) => p.path)).toEqual(["/", "/blog", "/"]);
    expect(moves.map((m) => `${m.from}>${m.to}`)).toEqual(["/blog>/", "/>/blog"]);
  });

  it("gives a visitor with only custom events no current page", () => {
    const { journeys, moves } = liveJourneys([view("a", "2026-12-04T10:09:00Z", "/x", { type: "event", name: "copy_code" })], now, 5);
    expect(journeys[0]).toMatchObject({ current_page: null, pages: [], events: [{ name: "copy_code", at: "2026-12-04T10:09:00Z" }] });
    expect(moves).toEqual([]);
  });

  it("answers nothing for an empty feed", () => {
    expect(liveJourneys([], now, 5)).toEqual({ journeys: [], moves: [] });
  });
});

describe("get_live_visitors", () => {
  it("answers the live counts with each visitor's path, reading the whole recent feed", async () => {
    const { calls, call } = await setup();
    const { r, data } = await call("get_live_visitors", { site_id: "s1", limit: 1 });
    expect(r.isError).toBeFalsy();
    expect(calls).toEqual([{ method: "live", siteId: "s1", period: { preset: "24h" }, limit: LIVE_FEED_LIMIT }]);
    expect(data).toMatchObject({ site_id: "s1", now: LIVE.now, window_minutes: 5, visitors_now: 1, pageviews_now: 2, pages_now: LIVE.pages, countries_now: LIVE.countries, minutes: LIVE.minutes });
    expect(data.journeys.map((j: { visitor: string }) => j.visitor)).toEqual(["Teal Fox"]);
    expect(data.moves).toEqual([{ visitor: "Teal Fox", visitor_id: "v1", from: "/pricing", to: "/signup", at: "2026-12-04T10:09:00.000Z" }]);
  });

  it("refuses a site outside the token without reading anything", async () => {
    const { calls, call } = await setup();
    const { r } = await call("get_live_visitors", { site_id: "s3" });
    expect(r.isError).toBe(true);
    expect(r.content).toEqual([{ type: "text", text: SITE_NOT_FOUND }]);
    expect(calls).toEqual([]);
  });

  it("says so when the install has no live view", async () => {
    const { r } = await (await setup()).call("get_live_visitors", { site_id: "s2" });
    expect(r.isError).toBe(true);
    expect(r.content).toEqual([{ type: "text", text: "Live visitors are not available on this LogBeam install." }]);
  });

  it("is offered only to tokens that can read", async () => {
    const names = async (scopes: string[]) => (await (await setup(scopes)).client.listTools()).tools.map((t) => t.name);
    expect(await names(["analytics:read"])).toContain("get_live_visitors");
    expect(await names(["notes:write"])).not.toContain("get_live_visitors");
  });
});
