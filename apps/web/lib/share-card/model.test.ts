import { describe, expect, it } from "vitest";
import type { Row } from "../stats/types";
import { aggregatePins, buildShot, changeNote, rowLabel, SHOT_ROWS, type ShotInput } from "./model";
import type { StatsShareOptions } from "./options";

const site = { name: "nexus-ui.com", domain: "nexus-ui.com", timezone: "UTC" };
const row = (key: string, visitors: number): Row => ({ key, visitors, pageviews: visitors * 2 });

function input(options: Partial<StatsShareOptions> & Pick<StatsShareOptions, "card">, rows: Row[], extra: Partial<ShotInput> = {}): ShotInput {
  return {
    options: { dimension: null, size: "wide", hideNumbers: false, subject: null, ...options },
    site,
    rangeLabel: "Last 30 days",
    summary: { visitors: rows.reduce((s, r) => s + r.visitors, 0), pageviews: 5000 },
    previous: { visitors: 100, pageviews: 300 },
    rows,
    ...extra,
  };
}

const COUNTRIES = [row("US", 380), row("IN", 140), row("DE", 90), row("GB", 70), row("BR", 50), row("CA", 40), row("FR", 30)];

describe("buildShot: locations", () => {
  it("counts the countries and names the period and site", () => {
    const shot = buildShot(input({ card: "countries", dimension: "country" }, COUNTRIES));
    expect(shot.headline).toBe("Visitors from 7 countries");
    expect(shot.sub).toBe("800 people visited nexus-ui.com in the last 30 days");
    expect(shot.section).toEqual({ title: "Locations", tab: "Countries", icon: "globe" });
  });

  it("draws at most SHOT_ROWS rows, spelt out, with shares and bars against the biggest", () => {
    const shot = buildShot(input({ card: "countries", dimension: "country" }, COUNTRIES));
    expect(shot.rows).toHaveLength(SHOT_ROWS);
    expect(shot.rows[0]).toMatchObject({ label: "United States", share: "48%", bar: 1, value: "380", mark: null });
    expect(shot.rows[1]!.bar).toBeCloseTo(140 / 380);
  });

  it("lights every country on the globe, named, heaviest first", () => {
    const shot = buildShot(input({ card: "countries", dimension: "country" }, COUNTRIES));
    expect(shot.hero.kind).toBe("globe");
    if (shot.hero.kind !== "globe") return;
    expect(shot.hero.pins).toHaveLength(7);
    expect(shot.hero.pins[0]).toEqual({ country: "US", weight: 1, label: "United States", share: "48%" });
    expect(shot.hero.pins[1]!.weight).toBeCloseTo(140 / 380);
  });

  it("says when every visitor came from one country", () => {
    expect(buildShot(input({ card: "countries", dimension: "country" }, [row("DE", 9)])).headline).toBe("Every visitor came from Germany");
  });

  it("says 500+ when the read was cut at its limit", () => {
    const rows = Array.from({ length: 500 }, (_, i) => row(`IN|Region|City ${i}`, 500 - i));
    expect(buildShot(input({ card: "countries", dimension: "city" }, rows, { rowsCapped: true })).headline).toBe("Visitors from 500+ cities");
  });

  it("names cities by city and puts them on the globe by their country", () => {
    const shot = buildShot(input({ card: "countries", dimension: "city" }, [row("US|California|San Francisco", 50), row("US|New York|New York", 30), row("", 99), row("DE|Berlin|Berlin", 20)]));
    expect(shot.rows.map((r) => r.label)).toEqual(["San Francisco", "New York", "Berlin"]);
    expect(shot.headline).toBe("Visitors from 3 cities");
    if (shot.hero.kind === "globe") expect(shot.hero.pins.map((p) => [p.country, p.weight])).toEqual([["US", 1], ["DE", 0.25]]);
  });

  it("never says how many people came when numbers are hidden", () => {
    const shot = buildShot(input({ card: "countries", dimension: "country", hideNumbers: true }, COUNTRIES));
    expect(shot.sub).toBe("Most came from United States · last 30 days");
    expect(shot.rows.every((r) => r.value === null)).toBe(true);
    expect(JSON.stringify(shot)).not.toMatch(/\b800\b|\b380\b/);
  });
});

describe("buildShot: sources", () => {
  const SOURCES = [row("", 230), row("google.com", 210), row("news.ycombinator.com", 160), row("chatgpt.com", 60), row("example.org", 20)];

  it("leads with the busiest named source by the name people know it by", () => {
    const shot = buildShot(input({ card: "sources", dimension: "source" }, SOURCES));
    expect(shot.headline).toBe("31% of visitors came from Google");
    expect(shot.sub).toBe("680 visitors from 4 sources in the last 30 days");
    expect(shot.rows.map((r) => r.label)).toEqual(["Direct / none", "Google", "Hacker News", "ChatGPT", "example.org"]);
  });

  it("marks rows with logos, the globe for direct, and a favicon for other sites", () => {
    const marks = buildShot(input({ card: "sources", dimension: "source" }, SOURCES)).rows.map((r) => r.mark);
    expect(marks).toEqual([{ kind: "direct" }, { kind: "brand", id: "google" }, { kind: "brand", id: "hackernews" }, { kind: "brand", id: "chatgpt" }, { kind: "site", domain: "example.org" }]);
  });

  it("says visitors came straight to the site when nothing else is named", () => {
    expect(buildShot(input({ card: "sources", dimension: "source" }, [row("", 10)])).headline).toBe("100% of visitors came straight to the site");
  });

  it("names channels in words with their outline", () => {
    const shot = buildShot(input({ card: "sources", dimension: "channel" }, [row("organic_social", 30), row("organic_search", 10)]));
    expect(shot.headline).toBe("75% of visitors came from social");
    expect(shot.rows[0]).toMatchObject({ label: "Social", mark: { kind: "channel", id: "organic_social" } });
  });
});

describe("buildShot: pages and devices", () => {
  it("calls / the Home page", () => {
    const shot = buildShot(input({ card: "pages", dimension: "page" }, [row("/", 30), row("/pricing", 10)]));
    expect(shot.headline).toBe("Most visited: Home page");
    expect(shot.hero.kind).toBe("pages");
  });

  it("speaks of landing and leaving pages", () => {
    expect(buildShot(input({ card: "pages", dimension: "entry_page" }, [row("/blog", 3), row("/", 1)])).headline).toBe("Most people land on /blog");
    expect(buildShot(input({ card: "pages", dimension: "exit_page" }, [row("/checkout", 3)])).headline).toBe("Most people leave from /checkout");
  });

  it("gives devices their glyph and browsers their logo", () => {
    const devices = buildShot(input({ card: "devices", dimension: "device" }, [row("desktop", 6), row("mobile", 4)]));
    expect(devices.headline).toBe("60% of visitors are on desktop");
    expect(devices.rows[0]!.mark).toEqual({ kind: "device", id: "desktop" });
    const browsers = buildShot(input({ card: "devices", dimension: "browser" }, [row("Chrome", 5), row("Arc", 5)]));
    expect(browsers.headline).toBe("50% of visitors use Chrome");
    expect(browsers.rows[0]!.mark).toEqual({ kind: "brand", id: "chrome" });
  });

  it("has words for a card with no visits", () => {
    expect(buildShot(input({ card: "pages", dimension: "page" }, [])).headline).toBe("No visits in last 30 days");
  });
});

describe("buildShot: overview", () => {
  const series = [
    { t: "2026-12-01T00:00:00.000Z", visitors: 10, pageviews: 20 },
    { t: "2026-12-02T00:00:00.000Z", visitors: 40, pageviews: 60 },
    { t: "2026-12-03T00:00:00.000Z", visitors: 20, pageviews: 30 },
  ];
  const overview = (hideNumbers: boolean) =>
    buildShot(input({ card: "overview", hideNumbers }, [], { summary: { visitors: 150, pageviews: 300 }, previous: { visitors: 100, pageviews: 300 }, engagement: { sessions: 10, bounces: 4, medianDurationSeconds: 95 }, series }));

  it("says how many came, and how that compares", () => {
    const shot = overview(false);
    expect(shot.headline).toBe("150 visitors in the last 30 days");
    expect(shot.sub).toBe("↑ 50% on the 30 days before");
    if (shot.hero.kind !== "chart") throw new Error("chart");
    expect(shot.hero.peak).toBe(1);
    expect(shot.hero.caption).toBe("Busiest day: Dec 2, 40 visitors");
    expect(shot.hero.stats.map((s) => s.value)).toEqual(["150", "300", "40%", "1m 35s"]);
  });

  it("speaks in changes only when numbers are hidden", () => {
    const shot = overview(true);
    expect(shot.headline).toBe("Visitors up 50% on the period before");
    if (shot.hero.kind !== "chart") throw new Error("chart");
    expect(shot.hero.caption).toBe("Busiest day: Dec 2");
    expect(shot.hero.stats.map((s) => s.value)).toEqual(["+50%", "0%", "40%", "1m 35s"]);
    expect(JSON.stringify(shot)).not.toMatch(/\b150\b|\b300\b/);
  });
});

describe("helpers", () => {
  it("changeNote compares with the same span before", () => {
    expect(changeNote(150, 100, "Last 7 days")).toBe("↑ 50% on the 7 days before");
    expect(changeNote(50, 100, "Last 7 days")).toBe("↓ 50% on the 7 days before");
    expect(changeNote(100, 100, "Last 7 days")).toBe("same as the 7 days before");
    expect(changeNote(100, 0, "Last 7 days")).toBe("");
    expect(changeNote(150, 100, "Dec 1 – Dec 5")).toBe("↑ 50% on the period before");
  });

  it("rowLabel falls back to the tab's empty label", () => {
    expect(rowLabel("source", "", "Direct / none")).toBe("Direct / none");
    expect(rowLabel("device", "tablet", "")).toBe("Tablet");
  });

  it("aggregatePins drops unknown places and sums a country's places", () => {
    expect(aggregatePins([{ country: "US", weight: 2 }, { country: null, weight: 5 }, { country: "US", weight: 3 }, { country: "DE", weight: 0 }], 10)).toEqual([{ country: "US", weight: 1, label: "United States", share: "50%" }]);
  });
});
