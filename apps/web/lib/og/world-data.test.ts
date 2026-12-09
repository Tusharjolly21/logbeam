import { describe, expect, it } from "vitest";
import { SHARE_CARDS } from "@logbeam/sites";
import type { RecapCard } from "../launches/share-card";
import type { Overview } from "../stats/types";
import { recapWorld, shareWorld } from "./world-data";

const card = (over: Partial<RecapCard> = {}): RecapCard => ({
  title: "Show HN: LogBeam",
  domain: "logbeam.io",
  platform: "hackernews",
  window: "Dec 6, 2:00 PM – Dec 7, 2:00 PM UTC",
  stats: [
    { kind: "visitors", label: "Visitors", value: "1,240", note: "in 24 hours" },
    { kind: "platform", label: "From Hacker News", value: "812", note: "65% of visitors" },
  ],
  hours: [
    { visitors: 2, label: "2 PM" },
    { visitors: 158, label: null },
  ],
  peak: { index: 1, value: "158", label: "3 PM" },
  sources: [
    { label: "Direct / none", brand: null, visitors: "300", share: 1 },
    { label: "news.ycombinator.com", brand: "hackernews", visitors: "812", share: 0.9 },
  ],
  countries: [{ code: "US", name: "United States", visitors: 500, share: "40%" }],
  ...over,
});

describe("recapWorld", () => {
  it("titles the shot with the launch and marks it with the platform's logo", () => {
    const w = recapWorld(card());
    expect(w).toMatchObject({ eyebrow: "Launch recap", title: "Show HN: LogBeam", mark: "hackernews", subtitle: "logbeam.io · Dec 6, 2:00 PM – Dec 7, 2:00 PM UTC" });
    expect(w.countries).toEqual(card().countries);
  });
  it("draws the platform column with its logo and the others with line icons", () => {
    expect(recapWorld(card()).stats.map((s) => [s.icon, s.brand])).toEqual([
      ["visitors", null],
      ["link", "hackernews"],
    ]);
  });
  it("captions the hourly bars with the busiest hour", () => {
    expect(recapWorld(card()).bars).toEqual({ values: [2, 158], peak: 1, caption: "Visitors per hour · busiest 3 PM, 158 visitors" });
    expect(recapWorld(card({ peak: null })).bars?.caption).toBe("Visitors per hour");
    expect(recapWorld(card({ hours: [], peak: null })).bars).toBeNull();
  });
  it("leads with the first source that has a logo, never a letter tile", () => {
    expect(recapWorld(card()).lead).toEqual({ brand: "hackernews", label: "news.ycombinator.com" });
    expect(recapWorld(card({ sources: [{ label: "Direct / none", brand: null, visitors: "3", share: 1 }] })).lead).toBeNull();
  });
});

const overview = (over: Partial<Overview> = {}): Overview => ({
  summary: { visitors: 1000, pageviews: 2500 },
  previous: { visitors: 720, pageviews: 1800 },
  engagement: { sessions: 1200, bounces: 480, medianDurationSeconds: 138 },
  previousEngagement: { sessions: 900, bounces: 400, medianDurationSeconds: 120 },
  series: [
    { t: "2026-12-05T00:00:00.000Z", visitors: 300, pageviews: 700 },
    { t: "2026-12-06T00:00:00.000Z", visitors: 700, pageviews: 1800 },
  ],
  breakdowns: {
    source: [
      { key: "", visitors: 400, pageviews: 900 },
      { key: "github.com", visitors: 250, pageviews: 600 },
    ],
    country: [
      { key: "us", visitors: 400, pageviews: 1000 },
      { key: "", visitors: 10, pageviews: 10 },
      { key: "DE", visitors: 150, pageviews: 300 },
    ],
  },
  ...over,
});
const site = { name: "Acme", domain: "acme.dev", timezone: "UTC" };
const all = [...SHARE_CARDS];

describe("shareWorld", () => {
  it("shows visitors with the change, pageviews, bounce rate and visit duration", () => {
    expect(shareWorld({ site, cards: all, overview: overview(), rangeLabel: "Last 30 days" }).stats).toEqual([
      { icon: "visitors", brand: null, label: "Visitors", value: "1,000", note: "↑ 39% on the 30 days before" },
      { icon: "pageviews", brand: null, label: "Pageviews", value: "2,500", note: "2.5 per visitor" },
      { icon: "bounce", brand: null, label: "Bounce rate", value: "40%", note: "left after one page" },
      { icon: "duration", brand: null, label: "Visit duration", value: "2m 18s", note: "median visit" },
    ]);
  });
  it("says when there is nothing to compare with, or no change", () => {
    const stat = (previous: number) => shareWorld({ site, cards: all, overview: overview({ previous: { visitors: previous, pageviews: 0 } }), rangeLabel: "Last 30 days" }).stats[0]!.note;
    expect(stat(0)).toBe("last 30 days");
    expect(stat(1000)).toBe("same as the 30 days before");
    expect(stat(2000)).toBe("↓ 50% on the 30 days before");
  });
  it("captions daily bars with the busiest day in the site's time zone", () => {
    expect(shareWorld({ site, cards: all, overview: overview(), rangeLabel: "Last 30 days" }).bars).toEqual({ values: [300, 700], peak: 1, caption: "Visitors per day · busiest Dec 6, 700 visitors" });
  });
  it("leads with the top known source and lights countries with a code", () => {
    const w = shareWorld({ site, cards: all, overview: overview(), rangeLabel: "Last 30 days" });
    expect(w.lead).toEqual({ brand: "github", label: "github.com" });
    expect(w.countries).toEqual([
      { code: "US", name: "United States", visitors: 400, share: "40%" },
      { code: "DE", name: "Germany", visitors: 150, share: "15%" },
    ]);
  });
  it("shows no more than the cards the owner left on", () => {
    const w = shareWorld({ site, cards: ["pages", "devices"], overview: overview(), rangeLabel: "Last 30 days" });
    expect(w).toMatchObject({ stats: [], bars: null, lead: null, countries: [] });
    expect(shareWorld({ site, cards: ["countries"], overview: overview(), rangeLabel: "Last 30 days" }).countries).toHaveLength(2);
  });
  it("names the site with a globe mark unless its domain has a logo, and cuts long names", () => {
    const w = shareWorld({ site: { ...site, name: "A".repeat(60) }, cards: ["chart"], overview: null, rangeLabel: "Last 30 days" });
    expect(w).toMatchObject({ eyebrow: "Public dashboard", mark: "globe", subtitle: "acme.dev · Last 30 days", stats: [], bars: null });
    expect(w.title).toHaveLength(40);
    expect(shareWorld({ site: { ...site, domain: "github.com" }, cards: [], overview: null, rangeLabel: "x" }).mark).toBe("github");
    expect(shareWorld({ site: { ...site, name: "GitHub.com", domain: "github.com" }, cards: [], overview: null, rangeLabel: "Last 30 days" }).subtitle).toBe("Last 30 days");
  });
});
