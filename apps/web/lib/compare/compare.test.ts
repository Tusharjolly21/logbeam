import { DEFAULT_CATALOG } from "@logbeam/billing";
import { describe, expect, it } from "vitest";
import { BRAND_ICON_DATA } from "@/lib/icons/brand-icons.generated";
import { parseInline } from "@/lib/inline-text";
import { SOURCE_PUBLIC } from "@/lib/marketing/content";
import { publicPages } from "@/lib/marketing/public-pages";
import { comparePath, competitor, COMPETITORS, logbeamColumn, ROW_KEYS, ROW_LABELS } from "./competitors";
import { compareMetadata, COMPARE_HUB, HUB_NAMED } from "./seo";

describe("comparisons", () => {
  it("have unique slugs and a page each in the sitemap", () => {
    expect(new Set(COMPETITORS.map((c) => c.slug)).size).toBe(COMPETITORS.length);
    const pages = publicPages().map((p) => p.path);
    expect(pages).toContain("/compare");
    for (const c of COMPETITORS) {
      expect(pages).toContain(comparePath(c));
      expect(competitor(c.slug)).toBe(c);
    }
    expect(competitor("nope")).toBeUndefined();
  });

  it("fill every row for both products", () => {
    const ours = logbeamColumn(DEFAULT_CATALOG);
    for (const k of ROW_KEYS) {
      expect(ROW_LABELS[k]).toBeTruthy();
      expect(ours[k]).toBeTruthy();
      for (const c of COMPETITORS) expect(c.them[k], `${c.slug}.${k}`).toBeTruthy();
    }
  });

  it("cite the other product's own https pages and when they were read", () => {
    for (const c of COMPETITORS) {
      expect(c.sources.length).toBeGreaterThan(0);
      for (const s of c.sources) expect(s.url.startsWith("https://")).toBe(true);
      expect(c.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("link only to public pages from the switching notes", () => {
    const pages = new Set(publicPages().map((p) => p.path));
    for (const c of COMPETITORS) for (const r of parseInline(c.switching)) if (r.kind === "link") expect(pages.has(r.href.split("#")[0]!), `${c.slug}: ${r.href}`).toBe(true);
  });

  it("are fair: each names where the other product is the better pick", () => {
    for (const c of COMPETITORS) expect(c.theirStrengths.length).toBeGreaterThanOrEqual(2);
  });

  it("take LogBeam's price, events, sites and trial from the billing catalog", () => {
    const ours = logbeamColumn(DEFAULT_CATALOG);
    const first = DEFAULT_CATALOG.plans[0]!;
    expect(ours.price).toBe(`$${first.priceCents.month / 100} a month for ${first.name} events and ${first.sites} sites`);
    expect(ours.trial).toBe(`${DEFAULT_CATALOG.trial.days} days on any plan, nothing charged until it ends`);
  });

  it.runIf(!SOURCE_PUBLIC)("claim nothing about open source or self-hosting for LogBeam while the code is private", () => {
    const ours = [...Object.values(logbeamColumn(DEFAULT_CATALOG)), ...COMPETITORS.flatMap((c) => c.ourStrengths)].join(" ").toLowerCase();
    expect(ours).not.toMatch(/open source|self-host|host it yourself|\bmit\b/);
  });

  it("show a real logo or an icon tile for each product, never a letter", () => {
    for (const c of COMPETITORS) expect(c.mark in BRAND_ICON_DATA).toBe(true);
  });

  it("have indexable metadata with a canonical address and a description that fits a search result", () => {
    for (const c of COMPETITORS) {
      const m = compareMetadata(c);
      expect(m.alternates?.canonical).toBe(comparePath(c));
      expect(m.robots).toEqual({ index: true, follow: true });
      expect(c.description.length).toBeLessThanOrEqual(160);
    }
  });

  it("lead the title with the '<product> alternative' people search for", () => {
    for (const c of COMPETITORS) {
      const title = (compareMetadata(c).title as { absolute: string }).absolute;
      expect(title.startsWith(`${c.name} alternative: LogBeam vs ${c.name}`)).toBe(true);
      expect(c.description).toContain(`${c.name} alternative`);
    }
  });

  it("name the most compared products in the hub's description", () => {
    for (const c of COMPETITORS.slice(0, HUB_NAMED)) expect(COMPARE_HUB.description).toContain(c.name);
    expect(COMPARE_HUB.description.length).toBeLessThanOrEqual(160);
  });

  it("cover the products people most often weigh LogBeam against", () => {
    expect(COMPETITORS.map((c) => c.slug)).toEqual(expect.arrayContaining(["google-analytics", "posthog", "plausible", "fathom", "umami", "matomo", "simple-analytics", "mixpanel", "amplitude", "vercel-web-analytics", "cloudflare-web-analytics", "pirsch", "rybbit", "openpanel"]));
  });
});
