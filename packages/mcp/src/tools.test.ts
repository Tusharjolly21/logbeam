import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { describe, expect, it, vi } from "vitest";
import { createMcpHandler, SITE_NOT_FOUND, toMajor } from "./index";
import { fakeAuth, fakeReader, fakeSites, fakeWriter, SECRET, type Call } from "./fakes.test-helpers";

async function setup() {
  const calls: Call[] = [];
  const handler = createMcpHandler({ auth: fakeAuth(), reader: fakeReader(calls), writer: fakeWriter(), sites: fakeSites, logger: { error: vi.fn() } });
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
  return { calls, call };
}

describe("wider analytics tools", () => {
  it("every new tool refuses a site outside the token without reading anything", async () => {
    const { calls, call } = await setup();
    for (const name of ["get_breakdown", "get_ai_traffic", "get_goals", "get_funnels", "get_custom_events", "get_revenue", "get_recent_visitors", "get_google_search"]) {
      const { r } = await call(name, { site_id: "s3", dimension: "country" });
      expect(r.isError, name).toBe(true);
      expect(r.content).toEqual([{ type: "text", text: SITE_NOT_FOUND }]);
    }
    expect(calls).toEqual([]);
  });

  it("get_traffic_overview adds sessions, bounce rate and visit duration with their change", async () => {
    const { data } = await (await setup()).call("get_traffic_overview", { site_id: "s1", include_series: false });
    expect(data.current).toEqual({ visitors: 150, pageviews: 400, sessions: 200, bounce_rate_percent: 45, median_visit_seconds: 75 });
    expect(data.previous).toMatchObject({ sessions: 160, bounce_rate_percent: 50, median_visit_seconds: null });
    expect(data.change_percent).toEqual({ visitors: 50, pageviews: null, sessions: 25, bounce_rate: -10, median_visit_seconds: null });
  });

  it("get_breakdown names the key after the dimension and labels empty values", async () => {
    const { calls, call } = await setup();
    const { data } = await call("get_breakdown", { site_id: "s1", dimension: "country", period: "30d", limit: 5 });
    expect(calls[0]).toMatchObject({ method: "breakdown", extra: "country", limit: 5, period: { preset: "30d" } });
    expect(data.rows).toEqual([
      { country: "US", visitors: 30, pageviews: 40, visitor_share_percent: 75 },
      { country: "(unknown)", visitors: 10, pageviews: 12, visitor_share_percent: 25 },
    ]);
    const bad = await call("get_breakdown", { site_id: "s1", dimension: "password" });
    expect(bad.r.isError).toBe(true);
  });

  it("get_ai_traffic gives AI referrals with their share of all visitors, and crawler requests", async () => {
    const { call } = await setup();
    const { data } = await call("get_ai_traffic", { site_id: "s1" });
    expect(data.referrals).toEqual({
      visitors: 40,
      share_of_all_visitors_percent: 10,
      assistants: [
        { source: "chatgpt.com", visitors: 30, pageviews: 41 },
        { source: "perplexity.ai", visitors: 10, pageviews: 10 },
      ],
    });
    expect(data.crawlers).toMatchObject({ requests: 300, change_percent: 50, providers: ["OpenAI", "Anthropic"], top: [{ crawler: "GPTBot", purpose: "training" }] });
    expect((await call("get_ai_traffic", { site_id: "s2" })).data.crawlers).toBeNull();
  });

  it("get_goals adds conversion rates, never above 100%", async () => {
    const { data } = await (await setup()).call("get_goals", { site_id: "s1" });
    expect(data.goals).toEqual([
      { goal_id: "g1", name: "Pricing", type: "page", match: "/pricing", visitors: 50, conversions: 70, conversion_rate_percent: 25 },
      { goal_id: "g2", name: "Signup", type: "event", match: "signup", visitors: 210, conversions: 230, conversion_rate_percent: 100 },
    ]);
  });

  it("get_funnels gives each step's share of the first and the drop-off, and can pick one funnel", async () => {
    const { call } = await setup();
    const { data } = await call("get_funnels", { site_id: "s1", funnel_id: "f1" });
    expect(data.funnels).toEqual([
      {
        funnel_id: "f1",
        name: "Checkout",
        conversion_percent: 25,
        window_days: 7,
        average_seconds_to_complete: 5400,
        steps: [
          { step: 1, name: "Pricing", type: "page", match: "/pricing", visitors: 200, of_first_step_percent: 100, dropped_from_previous: 0 },
          { step: 2, name: "Paid", type: "event", match: "purchase", visitors: 50, of_first_step_percent: 25, dropped_from_previous: 150 },
        ],
      },
    ]);
    const all = await call("get_funnels", { site_id: "s1" });
    expect(all.data.funnels[1]).toMatchObject({ funnel_id: "f2", conversion_percent: null, window_days: 1, average_seconds_to_complete: null });
    expect((await call("get_funnels", { site_id: "s1", funnel_id: "nope" })).r.isError).toBe(true);
  });

  it("get_custom_events drills from names to property keys to values", async () => {
    const { calls, call } = await setup();
    expect((await call("get_custom_events", { site_id: "s1" })).data.events).toEqual([{ event: "signup", events: 12, visitors: 10 }]);
    expect((await call("get_custom_events", { site_id: "s1", event: "signup" })).data.properties).toEqual(["plan", "source"]);
    const values = await call("get_custom_events", { site_id: "s1", event: "signup", property: "plan" });
    expect(values.data.values).toEqual([
      { value: "pro", events: 8, visitors: 7 },
      { value: "(not set)", events: 4, visitors: 3 },
    ]);
    expect(calls.map((c) => c.method)).toEqual(["events", "eventPropertyKeys", "eventPropertyValues"]);
    expect((await call("get_custom_events", { site_id: "s1", property: "plan" })).r.isError).toBe(true);
  });

  it("get_revenue reports amounts in currency units, change, per visitor and attribution", async () => {
    const { calls, call } = await setup();
    const { data } = await call("get_revenue", { site_id: "s1", attribute_by: "campaign" });
    expect(calls[0]).toMatchObject({ method: "revenue", extra: "campaign" });
    expect(data).toMatchObject({
      has_revenue: true,
      currency: "USD",
      current: { net: 1234.5, gross: 1300, refunded: 65.5, purchases: 30, refunds: 1, paying_customers: 25 },
      change_percent: { net: 23.5, purchases: 50 },
      revenue_per_visitor: 1.23,
      attributed_by: "campaign",
      attribution: [
        { utm_campaign: "google.com", net: 800, purchases: 20, customers: 17 },
        { utm_campaign: "(none)", net: 434.5, purchases: 10, customers: 8 },
      ],
    });
    expect((await call("get_revenue", { site_id: "s2" })).data).toMatchObject({ has_revenue: false });
  });

  it("converts minor units in the currency's own precision", () => {
    expect(toMajor(1999, "USD")).toBe(19.99);
    expect(toMajor(1999, "JPY")).toBe(1999);
    expect(toMajor(1999, "KWD")).toBe(1.999);
  });

  it("get_google_search sets Google's AI answers beside regular results", async () => {
    const { calls, call } = await setup();
    const { data } = await call("get_google_search", { site_id: "s1", period: "30d", limit: 5 });
    expect(calls[0]).toMatchObject({ method: "googleSearch", siteId: "s1", limit: 5, period: { preset: "30d" } });
    expect(data).toMatchObject({ status: "connected", property: "sc-domain:example.com", still_coming_in_from: "2026-12-03" });
    expect(data.google_search).toEqual({
      current: { clicks: 110, impressions: 3000, click_rate_percent: 3.67, average_position: 5.3 },
      previous: { clicks: 100, impressions: 2000, click_rate_percent: 5, average_position: 6 },
      change_percent: { clicks: 10, impressions: 50 },
    });
    expect(data.ai_answers).toEqual({
      current: { clicks: 10, impressions: 1000, click_rate_percent: 1 },
      previous: { clicks: 10, impressions: 500 },
      change_percent: { clicks: 0, impressions: 100 },
      share_of_google_impressions_percent: 33.3,
      counted_from: "2026-11-28",
      pages: [{ page: "https://example.com/blog", clicks: 6, impressions: 600 }],
    });
    expect(data.regular_results).toEqual({ clicks: 100, impressions: 2000, click_rate_percent: 5 });
    expect(data.searches).toEqual([{ search: "utm builder", clicks: 40, impressions: 800, click_rate_percent: 5, average_position: 2.4 }]);
    expect(data.countries[0]).toMatchObject({ country: "US" });
    expect(data.devices[0]).toMatchObject({ device: "Desktop" });
  });

  it("get_google_search says what to do when Search Console is not connected", async () => {
    const { data } = await (await setup()).call("get_google_search", { site_id: "s2" });
    expect(data).toEqual({ site_id: "s2", status: "not_connected", next_step: expect.stringContaining("Connect Google") });
  });

  it("get_recent_visitors lists visitors with direct traffic labelled", async () => {
    const { data } = await (await setup()).call("get_recent_visitors", { site_id: "s1", limit: 1 });
    expect(data.visitors).toEqual([
      { visitor_id: "v1", first_seen: "2026-12-04T10:00:00Z", last_seen: "2026-12-04T10:05:00Z", pageviews: 3, events: 1, entry_page: "/", source: "(direct)", country: "DE", device: "desktop", browser: "Firefox", os: "Linux" },
    ]);
  });
});
