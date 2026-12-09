import { describe, expect, it } from "vitest";
import type { ShareCard, ShareLink, Site } from "@logbeam/sites";
import type { DateRange } from "../range";
import type { EngagementStats, StatsSource } from "../stats/types";
import { shareImageData } from "./share-image";

const site: Site = { id: "s1", workspaceId: "w1", domain: "acme.dev", name: "Acme", publicKey: "lb_live_x", mode: "private", allowedOrigins: [], timezone: "Asia/Kolkata", createdAt: new Date(0) };
const link = (over: Partial<ShareLink> = {}): ShareLink => ({ token: "tok", createdAt: new Date(0), cards: ["chart", "sources", "countries"], passwordHash: null, embed: false, ...over });
const links = (l: ShareLink | null) => ({ open: async (token: string) => (l && token === l.token ? { site, link: l } : null) });

function stats() {
  const calls = { breakdowns: [] as string[], ranges: [] as DateRange[], limit: 0 };
  const source: StatsSource & EngagementStats = {
    summary: async (_id, range) => (calls.ranges.push(range), { visitors: 10, pageviews: 20 }),
    series: async () => [],
    breakdown: async (_id, _range, dimension, limit) => (calls.breakdowns.push(dimension), (calls.limit = limit), dimension === "country" ? [{ key: "IN", visitors: 6, pageviews: 9 }] : [{ key: "github.com", visitors: 4, pageviews: 5 }]),
    engagement: async () => ({ sessions: 10, bounces: 5, medianDurationSeconds: 30 }),
  };
  return { source, calls };
}
const now = new Date("2026-12-09T06:00:00Z");

describe("shareImageData", () => {
  it("is the plain card for a token that opens nothing", async () => {
    expect(await shareImageData(links(link()), stats().source, "nope", now)).toBeNull();
  });
  it("names nothing and reads nothing for a link behind a password", async () => {
    const s = stats();
    expect(await shareImageData(links(link({ passwordHash: "scrypt$x" })), s.source, "tok", now)).toBeNull();
    expect(s.calls.ranges).toEqual([]);
  });
  it("covers the last 30 days in the site's time zone, reading only the breakdowns the cards show", async () => {
    const s = stats();
    const data = await shareImageData(links(link()), s.source, "tok", now);
    expect(s.calls.breakdowns).toEqual(["source", "country"]);
    expect(s.calls.limit).toBe(12);
    expect(s.calls.ranges[0]!.preset).toBe("30d");
    expect(data).toMatchObject({ title: "Acme", subtitle: "acme.dev · Last 30 days", lead: { brand: "github", label: "github.com" } });
    expect(data!.countries.map((c) => c.code)).toEqual(["IN"]);
  });
  it("leaves out sources and countries when their cards are off", async () => {
    const s = stats();
    const data = await shareImageData(links(link({ cards: ["chart"] })), s.source, "tok", now);
    expect(s.calls.breakdowns).toEqual([]);
    expect(data).toMatchObject({ lead: null, countries: [] });
    expect(data!.stats).toHaveLength(4);
  });
  it("reads no numbers when no card on the image is on", async () => {
    const s = stats();
    const cards: ShareCard[] = ["pages", "events"];
    const data = await shareImageData(links(link({ cards })), s.source, "tok", now);
    expect(s.calls.ranges).toEqual([]);
    expect(data).toMatchObject({ title: "Acme", stats: [], bars: null, countries: [] });
  });
});
