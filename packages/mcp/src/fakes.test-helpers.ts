import type { AnalyticsReader, AnalyticsWriter, Authenticator, LiveSnapshot, Period, Principal, SiteCatalog } from "./ports";

export const PRINCIPAL: Principal = { tokenId: "tok1", workspaceId: "ws1", siteIds: ["s1", "s2"], scopes: ["analytics:read"] };
export const SECRET = "lb_at_good";

export function fakeAuth(principal: Principal | null = PRINCIPAL): Authenticator {
  return { verify: async (t) => (t === SECRET ? principal : null) };
}

export const fakeSites: SiteCatalog = {
  listForWorkspace: async (ws) =>
    ws === "ws1"
      ? [
          { id: "s1", name: "Marketing", domain: "example.com" },
          { id: "s2", name: "Docs", domain: "docs.example.com" },
          { id: "s3", name: "Secret", domain: "internal.example.com" },
        ]
      : [],
};

const P = { start: "2026-11-28T00:00:00.000Z", end: "2026-12-05T00:00:00.000Z", interval: "day" as const, time_zone: "UTC" };

/** Two visitors: Teal Fox went / -> /pricing -> /signup and signed up; Amber Owl reloaded /docs and left 9 minutes ago. */
export const LIVE: LiveSnapshot = {
  now: "2026-12-04T10:10:00.000Z",
  windowMinutes: 5,
  visitors: 1,
  pageviews: 2,
  pages: [{ path: "/signup", visitors: 1 }],
  countries: [{ country: "IN", visitors: 1 }],
  minutes: [{ t: "2026-12-04T10:10:00.000Z", visitors: 1, pageviews: 2 }],
  feed: [
    { ts: "2026-12-04T10:09:30.000Z", type: "event", name: "signup", path: "/signup", referrer: "", country: "IN", device: "desktop", browser: "Chrome", visitor: "Teal Fox", visitorId: "v1", person: "Asha" },
    { ts: "2026-12-04T10:09:00.000Z", type: "pageview", name: "", path: "/signup", referrer: "", country: "IN", device: "desktop", browser: "Chrome", visitor: "Teal Fox", visitorId: "v1" },
    { ts: "2026-12-04T10:07:00.000Z", type: "pageview", name: "", path: "/pricing", referrer: "", country: "IN", device: "desktop", browser: "Chrome", visitor: "Teal Fox", visitorId: "v1" },
    { ts: "2026-12-04T10:06:00.000Z", type: "pageview", name: "", path: "/", referrer: "google.com", country: "IN", device: "desktop", browser: "Chrome", visitor: "Teal Fox", visitorId: "v1" },
    { ts: "2026-12-04T10:01:00.000Z", type: "pageview", name: "", path: "/docs", referrer: "", country: "", device: "mobile", browser: "Safari", visitor: "Amber Owl", visitorId: "v2" },
    { ts: "2026-12-04T10:00:00.000Z", type: "pageview", name: "", path: "/docs", referrer: "", country: "", device: "mobile", browser: "Safari", visitor: "Amber Owl", visitorId: "v2" },
  ],
};

export type Call = { method: string; siteId: string; period: Period; limit?: number; extra?: unknown };

export function fakeReader(calls: Call[] = []): AnalyticsReader {
  return {
    async overview(siteId, period) {
      calls.push({ method: "overview", siteId, period });
      return {
        period: P,
        current: { visitors: 150, pageviews: 400 },
        previous: { visitors: 100, pageviews: 0 },
        engagement: { sessions: 200, bounces: 90, medianDurationSeconds: 75 },
        previousEngagement: { sessions: 160, bounces: 80, medianDurationSeconds: null },
        series: [{ t: P.start, visitors: 150, pageviews: 400 }],
      };
    },
    async breakdown(siteId, period, dimension, limit) {
      calls.push({ method: "breakdown", siteId, period, limit, extra: dimension });
      return { period: P, rows: [{ key: "US", visitors: 30, pageviews: 40 }, { key: "", visitors: 10, pageviews: 12 }] };
    },
    async aiReferrals(siteId, period, limit) {
      calls.push({ method: "aiReferrals", siteId, period, limit });
      return { period: P, totalVisitors: 400, rows: [{ key: "chatgpt.com", visitors: 30, pageviews: 41 }, { key: "perplexity.ai", visitors: 10, pageviews: 10 }] };
    },
    async aiCrawlers(siteId, period, limit) {
      calls.push({ method: "aiCrawlers", siteId, period, limit });
      if (siteId === "s2") return null;
      return { period: P, requests: 300, previousRequests: 200, pages: 12, providers: ["OpenAI", "Anthropic"], rows: [{ provider: "OpenAI", crawler: "GPTBot", purpose: "training", path: "/docs", requests: 120, lastSeen: "2026-12-04T10:00:00.000Z" }] };
    },
    async goals(siteId, period) {
      calls.push({ method: "goals", siteId, period });
      return {
        period: P,
        totalVisitors: 200,
        goals: [
          { id: "g1", name: "Pricing", kind: "page", match: "/pricing", visitors: 50, conversions: 70 },
          { id: "g2", name: "Signup", kind: "event", match: "signup", visitors: 210, conversions: 230 },
        ],
      };
    },
    async funnels(siteId, period) {
      calls.push({ method: "funnels", siteId, period });
      return {
        period: P,
        funnels: [
          { id: "f1", name: "Checkout", windowDays: 7, avgCompletionMs: 5_400_000, steps: [{ name: "Pricing", kind: "page", match: "/pricing", visitors: 200 }, { name: "Paid", kind: "event", match: "purchase", visitors: 50 }] },
          { id: "f2", name: "Empty", windowDays: 1, avgCompletionMs: null, steps: [{ name: "A", kind: "page", match: "/a", visitors: 0 }, { name: "B", kind: "page", match: "/b", visitors: 0 }] },
        ],
      };
    },
    async events(siteId, period, limit) {
      calls.push({ method: "events", siteId, period, limit });
      return { period: P, rows: [{ key: "signup", events: 12, visitors: 10 }] };
    },
    async eventPropertyKeys(siteId, period, event, limit) {
      calls.push({ method: "eventPropertyKeys", siteId, period, limit, extra: event });
      return { period: P, keys: ["plan", "source"] };
    },
    async eventPropertyValues(siteId, period, event, property, limit) {
      calls.push({ method: "eventPropertyValues", siteId, period, limit, extra: [event, property] });
      return { period: P, rows: [{ key: "pro", events: 8, visitors: 7 }, { key: "", events: 4, visitors: 3 }] };
    },
    async revenue(siteId, period, by, limit) {
      calls.push({ method: "revenue", siteId, period, limit, extra: by });
      if (siteId === "s2") {
        const none = { currency: "", netCents: 0, grossCents: 0, refundedCents: 0, purchases: 0, refunds: 0, payingCustomers: 0 };
        return { period: P, current: none, previous: none, visitors: 10, attribution: [] };
      }
      return {
        period: P,
        current: { currency: "USD", netCents: 123_450, grossCents: 130_000, refundedCents: 6_550, purchases: 30, refunds: 1, payingCustomers: 25 },
        previous: { currency: "USD", netCents: 100_000, grossCents: 100_000, refundedCents: 0, purchases: 20, refunds: 0, payingCustomers: 18 },
        visitors: 1000,
        attribution: [{ key: "google.com", revenueCents: 80_000, purchases: 20, customers: 17 }, { key: "", revenueCents: 43_450, purchases: 10, customers: 8 }],
      };
    },
    async visitors(siteId, period, limit) {
      calls.push({ method: "visitors", siteId, period, limit });
      return {
        period: P,
        visitors: [{ visitorId: "v1", firstSeen: "2026-12-04T10:00:00Z", lastSeen: "2026-12-04T10:05:00Z", pageviews: 3, events: 1, entryPath: "/", entryReferrer: "", country: "DE", device: "desktop", browser: "Firefox", os: "Linux" }],
      };
    },
    async live(siteId, feedLimit) {
      calls.push({ method: "live", siteId, period: { preset: "24h" }, limit: feedLimit });
      if (siteId === "s2") return null;
      return LIVE;
    },
    async googleSearch(siteId, period, limit) {
      calls.push({ method: "googleSearch", siteId, period, limit });
      if (siteId !== "s1") return { status: "not_connected" };
      const f = (clicks: number, impressions: number, position: number | null) => ({ clicks, impressions, ctr: impressions ? clicks / impressions : null, position });
      return {
        status: "connected",
        property: "sc-domain:example.com",
        days: { start: "2026-11-28", end: "2026-12-04" },
        previousDays: { start: "2026-11-21", end: "2026-11-27" },
        totals: f(110, 3000, 5.25),
        previous: f(100, 2000, 6),
        ai: { totals: f(10, 1000, null), previous: f(10, 500, null), pages: [{ key: "https://example.com/blog", ...f(6, 600, null) }], partial: false },
        queries: [{ key: "utm builder", ...f(40, 800, 2.44) }],
        pages: [{ key: "https://example.com/", ...f(70, 1500, 3) }],
        countries: [{ key: "US", ...f(50, 1000, 4) }],
        devices: [{ key: "Desktop", ...f(80, 2000, 5) }],
        incompleteFrom: "2026-12-03",
      };
    },
    async notes(siteId, period) {
      calls.push({ method: "notes", siteId, period });
      return { period: P, notes: [{ id: "n1", day: "2026-12-01", text: "Launched on Product Hunt" }] };
    },
    async topPages(siteId, period, limit) {
      calls.push({ method: "topPages", siteId, period, limit });
      return { period: P, rows: [{ key: "/", visitors: 3, pageviews: 5 }, { key: "/pricing", visitors: 1, pageviews: 1 }] };
    },
    async topSources(siteId, period, limit) {
      calls.push({ method: "topSources", siteId, period, limit });
      return { period: P, rows: [{ key: "google.com", visitors: 62, pageviews: 90 }, { key: "", visitors: 25, pageviews: 30 }, { key: "news.ycombinator.com", visitors: 13, pageviews: 13 }] };
    },
  };
}

export type Write = { method: string; siteId: string; input: unknown };

/** Accepts everything except a goal on /taken and a note saying "again" (which already exists). */
export function fakeWriter(writes: Write[] = []): AnalyticsWriter {
  return {
    async createGoal(siteId, input) {
      writes.push({ method: "createGoal", siteId, input });
      if (input.match === "/taken") return { ok: false, error: "A goal for this already exists." };
      return { ok: true, value: { id: "g9", name: input.name ?? `Visit ${input.match}`, kind: input.kind, match: input.match } };
    },
    async createFunnel(siteId, input) {
      writes.push({ method: "createFunnel", siteId, input });
      return { ok: true, value: { id: "f9", name: input.name, windowDays: input.windowDays ?? 1, steps: input.steps.map((s) => ({ kind: s.kind, match: s.match, name: s.name ?? s.match })) } };
    },
    async addNote(siteId, input) {
      writes.push({ method: "addNote", siteId, input });
      return { ok: true, value: { note: { id: "n9", day: input.day ?? "2026-12-04", text: input.text }, existed: input.text === "again" } };
    },
  };
}
