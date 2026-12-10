import { describe, expect, it } from "vitest";
import type { RealtimeSnapshot } from "../realtime/types";
import { SHOT_ROWS } from "./model";
import { REALTIME_PAGES, realtimeShot, RIGHT_NOW } from "./realtime-shot";

const site = { name: "nexus-ui.com", domain: "nexus-ui.com" };
type Snap = Pick<RealtimeSnapshot, "visitors" | "pages" | "countries">;

const SNAP: Snap = {
  visitors: 12,
  pages: [
    { path: "/", visitors: 6 },
    { path: "/pricing", visitors: 3 },
    { path: "/docs", visitors: 2 },
    { path: "/blog", visitors: 1 },
  ],
  countries: [
    { country: "US", visitors: 7 },
    { country: "de", visitors: 3 },
    { country: "IN", visitors: 2 },
  ],
};

describe("realtimeShot", () => {
  it("says how many people are on the site now, from where, reading what", () => {
    const shot = realtimeShot(SNAP, site, { hideNumbers: false });
    expect(shot.headline).toBe("12 people on nexus-ui.com right now");
    expect(shot.sub).toBe("From 3 countries, reading 4 pages");
    expect(shot.range).toBe(RIGHT_NOW);
    expect(shot.live).toBe(true);
    expect(shot.section).toEqual({ title: "Realtime", tab: null, icon: "pulse" });
  });

  it("lists the pages being read, the home page by name, with shares of the people on them", () => {
    const shot = realtimeShot(SNAP, site, { hideNumbers: false });
    expect(shot.rows[0]).toEqual({ key: "/", label: "Home page", share: "50%", bar: 1, value: "6", mark: null });
    expect(shot.rows[1]).toMatchObject({ label: "/pricing", share: "25%", bar: 0.5 });
  });

  it("lights their countries on the globe, heaviest first, whatever the case of the code", () => {
    const shot = realtimeShot(SNAP, site, { hideNumbers: false });
    if (shot.hero.kind !== "globe") throw new Error("expected the globe");
    expect(shot.hero.pins.map((p) => [p.country, p.label, p.share])).toEqual([
      ["US", "United States", "58%"],
      ["DE", "Germany", "25%"],
      ["IN", "India", "17%"],
    ]);
  });

  it("never says how many people there are when numbers are hidden", () => {
    const shot = realtimeShot(SNAP, site, { hideNumbers: true });
    expect(shot.headline).toBe("People from 3 countries on nexus-ui.com right now");
    expect(shot.sub).toBe("Reading 4 pages, most on Home page");
    expect(shot.rows.every((r) => r.value === null)).toBe(true);
    expect(JSON.stringify(shot)).not.toMatch(/\b12\b/);
  });

  it("names the one country when everyone is from it", () => {
    const one: Snap = { visitors: 1, pages: [{ path: "/a", visitors: 1 }], countries: [{ country: "FR", visitors: 1 }] };
    expect(realtimeShot(one, site, { hideNumbers: false })).toMatchObject({ headline: "1 person on nexus-ui.com right now", sub: "All from France, reading 1 page" });
    expect(realtimeShot(one, site, { hideNumbers: true }).headline).toBe("People from France on nexus-ui.com right now");
  });

  it("says it is quiet when nobody is there", () => {
    const shot = realtimeShot({ visitors: 0, pages: [], countries: [] }, site, { hideNumbers: false });
    expect(shot).toMatchObject({ headline: "Quiet on nexus-ui.com right now", rows: [], hero: { kind: "globe", pins: [] } });
  });

  it("draws at most SHOT_ROWS rows and counts pages past the read limit as more", () => {
    const pages = Array.from({ length: REALTIME_PAGES }, (_, i) => ({ path: `/p${i}`, visitors: REALTIME_PAGES - i }));
    const shot = realtimeShot({ visitors: 300, pages, countries: [] }, site, { hideNumbers: false });
    expect(shot.rows).toHaveLength(SHOT_ROWS);
    expect(shot.sub).toBe(`Reading ${REALTIME_PAGES}+ pages`);
  });
});
