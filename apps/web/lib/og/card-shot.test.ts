import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { ImageResponse } from "next/og";
import type { CardShot, ShotHero } from "../share-card/model";
import type { ShotImages } from "../share-card/images";
import { SHARE_SIZES, type ShareSize } from "../share-card/options";
import { CardShotImage } from "./card-shot";
import { ogFonts } from "./fonts";

const images: ShotImages = { art: new Map(), favicons: new Map(), site: { brand: null, favicon: null } };

function shot(hero: ShotHero): CardShot {
  return {
    site: { name: "nexus-ui.com", domain: "nexus-ui.com" },
    range: "Last 30 days",
    section: { title: "Sources", tab: "Referrers", icon: "link" },
    headline: "41% of visitors came from Google",
    sub: "2,251 visitors from 27 sources in the last 30 days",
    rows: [
      { key: "google.com", label: "Google", share: "41%", bar: 1, value: "923", mark: { kind: "brand", id: "google" } },
      { key: "", label: "Direct / none", share: "22%", bar: 0.5, value: "495", mark: { kind: "direct" } },
      { key: "desktop", label: "Desktop", share: "11%", bar: 0.3, value: "248", mark: { kind: "device", id: "desktop" } },
      { key: "ai", label: "AI assistants", share: "8%", bar: 0.2, value: null, mark: { kind: "channel", id: "ai" } },
      { key: "example.org", label: "example.org", share: "5%", bar: 0.1, value: null, mark: { kind: "site", domain: "example.org" } },
    ],
    hero,
  };
}

const HEROES: ShotHero[] = [
  { kind: "globe", pins: [{ country: "US", weight: 1, label: "United States", share: "38%" }, { country: "DE", weight: 0.3, label: "Germany", share: "9%" }] },
  { kind: "logos" },
  { kind: "devices" },
  { kind: "pages" },
  { kind: "chart", values: [3, 9, 4], peak: 1, caption: "Busiest day: Dec 2", stats: [{ label: "Visitors", value: "150", note: "↑ 50%" }] },
  { kind: "rings", goals: [{ name: "Signup", rate: 0.27, share: "27%" }, { name: "Docs", rate: 0, share: "0%" }, { name: "Demo", rate: 1, share: "100%" }] },
  { kind: "funnel", steps: [{ name: "Pricing", kept: 1, share: "100%", drop: null }, { name: "Signup", kept: 0.08, share: "8.0%", drop: "−92%" }] },
  { kind: "grid", rows: [{ label: "Nov 30", cells: [{ rate: 0.2, running: false }, { rate: 0.1, running: true }] }, { label: "Dec 7", cells: [] }], max: 0.2 },
];

async function png(s: CardShot, size: ShareSize): Promise<Uint8Array> {
  const res = new ImageResponse(createElement(CardShotImage, { shot: s, images, size }), { ...SHARE_SIZES[size], fonts: ogFonts() });
  return new Uint8Array(await res.arrayBuffer());
}

describe("CardShotImage", () => {
  it.each(HEROES.map((h) => [h.kind, h] as const))("draws the %s visual at both sizes", async (_, hero) => {
    for (const size of ["wide", "tall"] as const) {
      const bytes = await png(shot(hero), size);
      expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG");
      // The PNG header's width and height.
      const view = new DataView(bytes.buffer);
      expect([view.getUint32(16), view.getUint32(20)]).toEqual([SHARE_SIZES[size].width, SHARE_SIZES[size].height]);
    }
  }, 30000);

  it("draws a live count with its blue dot and the report icons", async () => {
    for (const icon of ["pulse", "coin"] as const) {
      const bytes = await png({ ...shot(HEROES[0]!), live: icon === "pulse", range: "Right now", section: { title: "Realtime", tab: null, icon } }, "wide");
      expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG");
    }
  }, 30000);
});
