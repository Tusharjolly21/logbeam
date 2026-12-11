import { describe, expect, it, vi } from "vitest";
import { resolveRange } from "../range";
import type { RealtimeSnapshot } from "../realtime/types";
import type { EngagementStats, StatsSource } from "../stats/types";
import { handleShareImage, type ShareImageRequest } from "./handler";

const site = { id: "s1", name: "nexus-ui.com", domain: "nexus-ui.com", timezone: "UTC" };
const now = new Date("2026-12-10T12:00:00Z");

type Stats = ShareImageRequest["stats"] extends () => infer S ? S : never;

const snapshot: RealtimeSnapshot = {
  now: now.toISOString(),
  windowMinutes: 5,
  visitors: 3,
  pageviews: 7,
  pages: [{ path: "/", visitors: 2 }, { path: "/pricing", visitors: 1 }],
  countries: [{ country: "DE", visitors: 2 }, { country: "US", visitors: 1 }],
  minutes: [],
  feed: [],
};

const goal = { id: "g1", siteId: "s1", name: "Signup", kind: "event" as const, match: "signup", createdAt: now };
const funnel = { id: "f1", siteId: "s1", name: "Pricing to signup", windowDays: 1, createdAt: now, steps: [{ name: "Pricing", kind: "page" as const, match: "/pricing" }, { name: "Signup", kind: "event" as const, match: "signup" }] };

function stats(): Stats {
  return {
    summary: vi.fn(async () => ({ visitors: 10, pageviews: 20 })),
    engagement: vi.fn(async () => ({ sessions: 4, bounces: 1, medianDurationSeconds: 30 })),
    series: vi.fn(async () => []),
    breakdown: vi.fn(async () => [{ key: "US", visitors: 7, pageviews: 9 }, { key: "DE", visitors: 3, pageviews: 4 }]),
    revenueSummary: vi.fn(async () => ({ currency: "USD", grossCents: 50_000, refundedCents: 0, netCents: 50_000, purchases: 5, refunds: 0, payingCustomers: 4, otherCurrencyEvents: 0, convertedEvents: 0, ratesDate: "" })),
    attribution: vi.fn(async () => [{ key: "google.com", revenueCents: 30_000, purchases: 3, customers: 3 }, { key: "", revenueCents: 20_000, purchases: 2, customers: 1 }]),
    goalConversions: vi.fn(async () => [{ visitors: 4, conversions: 5 }]),
    funnel: vi.fn(async () => ({ reached: [10, 4], avgCompletionMs: 60_000 })),
    weeklyRetention: vi.fn(async () => [
      { week: "2026-11-23", visitors: 10, returned: [4, 2] },
      { week: "2026-11-30", visitors: 10, returned: [3] },
      { week: "2026-12-07", visitors: 5, returned: [] },
    ]),
  } as unknown as Stats;

}

function request(over: Partial<ShareImageRequest> = {}): ShareImageRequest {
  return {
    userId: "u1",
    siteId: "s1",
    findSite: async (id) => (id === "s1" ? site : null),
    stats,
    realtime: () => ({ snapshot: vi.fn(async () => snapshot) }),
    goals: () => ({ list: vi.fn(async (id: string) => (id === "s1" ? [goal] : [])) }),
    funnels: () => ({ list: vi.fn(async (id: string) => (id === "s1" ? [funnel] : [])) }),
    query: { card: "countries" },
    range: (tz) => resolveRange({ range: "7d" }, now, tz),
    now,
    render: vi.fn(async () => new Response(new Uint8Array([137, 80]), { headers: { "content-type": "image/png" } })),
    ...over,
  };
}

describe("handleShareImage", () => {
  it("draws the card as a private PNG", async () => {
    const req = request();
    const res = await handleShareImage(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("private, max-age=60");
    expect(res.headers.get("content-disposition")).toBeNull();
    expect(decodeURIComponent(res.headers.get("x-share-headline")!)).toBe("Visitors from 2 countries");
    const [shot, size] = vi.mocked(req.render).mock.calls[0]!;
    expect(shot.headline).toBe("Visitors from 2 countries");
    expect(size).toBe("wide");
  });

  it("names the file when asked to download", async () => {
    const res = await handleShareImage(request({ query: { card: "countries", download: "1" } }));
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="nexus-ui-com-locations-last-7-days.png"');
  });

  it("refuses an unknown card, a signed-out user and a site the user cannot read", async () => {
    expect((await handleShareImage(request({ query: { card: "secrets" } }))).status).toBe(400);
    expect((await handleShareImage(request({ userId: null }))).status).toBe(401);
    expect((await handleShareImage(request({ siteId: "other" }))).status).toBe(404);
  });

  it("opens the public demo to everyone", async () => {
    const res = await handleShareImage(request({ userId: null, siteId: "demo", publicSite: { ...site, id: "demo" } }));
    expect(res.status).toBe(200);
  });

  it("answers 503 and draws nothing when the numbers cannot be read", async () => {
    const broken = () => ({ ...stats(), breakdown: async () => { throw new Error("down"); } }) as unknown as StatsSource & EngagementStats as Stats;
    const req = request({ stats: broken });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await handleShareImage(req)).status).toBe(503);
    expect(req.render).not.toHaveBeenCalled();
  });

  it("reads the overview card's chart and the tall size", async () => {
    const s = stats();
    const req = request({ stats: () => s, query: { card: "overview", size: "tall" } });
    await handleShareImage(req);
    expect(s.series).toHaveBeenCalled();
    expect(s.breakdown).not.toHaveBeenCalled();
    expect(vi.mocked(req.render).mock.calls[0]![1]).toBe("tall");
  });

  it("draws who is on the site right now, whatever the range", async () => {
    const live = vi.fn(async () => snapshot);
    const s = stats();
    const req = request({ stats: () => s, realtime: () => ({ snapshot: live }), query: { card: "realtime", download: "1" } });
    const res = await handleShareImage(req);
    expect(res.status).toBe(200);
    expect(live).toHaveBeenCalledWith("s1", now, expect.objectContaining({ pageLimit: 20 }));
    expect(s.summary).not.toHaveBeenCalled();
    expect(decodeURIComponent(res.headers.get("x-share-headline")!)).toBe("3 people on nexus-ui.com right now");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="nexus-ui-com-realtime-right-now.png"');
  });

  it("draws what the period earned and where its buyers came from", async () => {
    const s = stats();
    const req = request({ stats: () => s, query: { card: "revenue" } });
    const res = await handleShareImage(req);
    expect(res.status).toBe(200);
    expect(s.attribution).toHaveBeenCalledWith("s1", expect.anything(), "source", "USD", expect.any(Number));
    const [shot] = vi.mocked(req.render).mock.calls[0]!;
    expect(shot.headline).toBe("$500.00 earned in 7 days");
    expect(shot.rows.map((r) => r.label)).toEqual(["Google", "Direct / none"]);
  });

  it("draws the goals the site has, by the share of visitors who reached each", async () => {
    const req = request({ query: { card: "goals" } });
    expect((await handleShareImage(req)).status).toBe(200);
    expect(vi.mocked(req.render).mock.calls[0]![0].headline).toBe("40% of visitors reached Signup");
  });

  it("draws the funnel asked for, the first when none is, and 404 for one the site does not have", async () => {
    const first = request({ query: { card: "funnels" } });
    await handleShareImage(first);
    expect(vi.mocked(first.render).mock.calls[0]![0].headline).toBe("40% went from Pricing to Signup");
    expect((await handleShareImage(request({ query: { card: "funnels", of: "f1" } }))).status).toBe(200);
    const missing = request({ query: { card: "funnels", of: "f9" } });
    expect((await handleShareImage(missing)).status).toBe(404);
    expect(missing.render).not.toHaveBeenCalled();
  });

  it("draws the returning grid over the weeks asked for", async () => {
    const s = stats();
    const req = request({ stats: () => s, query: { card: "returning", of: "8" } });
    expect((await handleShareImage(req)).status).toBe(200);
    expect(s.weeklyRetention).toHaveBeenCalledWith("s1", 8, now, "UTC");
    expect(vi.mocked(req.render).mock.calls[0]![0].range).toBe("Last 8 weeks");
  });
});
