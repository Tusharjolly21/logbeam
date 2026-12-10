import { describe, expect, it, vi } from "vitest";
import { resolveRange } from "../range";
import type { EngagementStats, StatsSource } from "../stats/types";
import { handleShareImage, type ShareImageRequest } from "./handler";

const site = { id: "s1", name: "nexus-ui.com", domain: "nexus-ui.com", timezone: "UTC" };
const now = new Date("2026-12-10T12:00:00Z");

function stats(): StatsSource & EngagementStats {
  return {
    summary: vi.fn(async () => ({ visitors: 10, pageviews: 20 })),
    engagement: vi.fn(async () => ({ sessions: 4, bounces: 1, medianDurationSeconds: 30 })),
    series: vi.fn(async () => []),
    breakdown: vi.fn(async () => [{ key: "US", visitors: 7, pageviews: 9 }, { key: "DE", visitors: 3, pageviews: 4 }]),
  } as unknown as StatsSource & EngagementStats;
}

function request(over: Partial<ShareImageRequest> = {}): ShareImageRequest {
  return {
    userId: "u1",
    siteId: "s1",
    findSite: async (id) => (id === "s1" ? site : null),
    stats,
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
    const broken = () => ({ ...stats(), breakdown: async () => { throw new Error("down"); } }) as unknown as StatsSource & EngagementStats;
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
});
