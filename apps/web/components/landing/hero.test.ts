import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { countryName } from "@/lib/dashboard/labels";
import { HERO } from "@/lib/marketing/content";
import { SAMPLE_VISITS } from "@/lib/marketing/hero-samples";
import { Hero } from "./hero";
import { LAUNCH, launchCopy } from "@/lib/marketing/launch";

const html = renderToStaticMarkup(createElement(Hero, { trialDays: 7 }));
const text = html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&");

describe("Hero", () => {
  it("leads with the headline, the eyebrow and both calls to action", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(text).toContain("See which visits");
    expect(text).toContain(HERO.eyebrow);
    expect(text).toContain(launchCopy(undefined, 7).heroLabel);
    expect(html).toContain(`href="${LAUNCH.href}"`);
    expect(html).toContain('href="/demo"');
    expect(text).toContain("Try the live demo");
    for (const p of HERO.proof) expect(text).toContain(p);
  });

  it("serves the globe as a placeholder disc, so its code never holds up the headline", () => {
    expect(html).toContain("aspect-square w-full rounded-full");
    expect(html).not.toContain("<canvas");
  });

  it("draws no fake browser window around the product", () => {
    expect(text).not.toContain("logbeam.io/dashboard");
    expect(html).not.toMatch(/radial-gradient/);
  });

  it("shows live visits with each source's name and country, on labelled sample data", () => {
    for (const v of SAMPLE_VISITS.slice(0, 3)) {
      expect(text).toContain(v.page);
      expect(text).toContain(`${v.source} · ${countryName(v.country)}`);
    }
    expect(text).toContain("Sample data");
  });

  it("draws a logo for every branded source, never a letter tile", () => {
    const branded = SAMPLE_VISITS.slice(0, 3).filter((v) => v.brand);
    expect(html.match(/<svg/g)!.length).toBeGreaterThan(branded.length);
    expect(text).not.toMatch(/\b[A-Z]\b\s+(ChatGPT|Hacker News|Google)/);
  });
});
