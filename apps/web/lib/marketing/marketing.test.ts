import { createCatalog, DEFAULT_CATALOG } from "@logbeam/billing";
import { describe, expect, it } from "vitest";
import { FAQ, NAV } from "./content";
import { HERO_RANGES, heroData, type HeroRange } from "./demo";
import { pricingView, retentionLabel } from "./pricing";
import { homeJsonLd, homeMetadata, jsonLdScript, PRIVATE_PATHS, robots, sitemap } from "./seo";

describe("pricingView", () => {
  const view = pricingView(DEFAULT_CATALOG);

  it("shows every paid plan in catalog order, with the catalog's own limits", () => {
    expect(view.tiers.map((t) => t.events)).toEqual(DEFAULT_CATALOG.plans.map((p) => p.name));
    for (const [i, t] of view.tiers.entries()) {
      const plan = DEFAULT_CATALOG.plans[i]!;
      expect(t).toMatchObject({ id: plan.id, monthlyEvents: plan.monthlyEvents, sites: plan.sites, seats: plan.seats });
      expect(t.price.month.totalCents).toBe(plan.priceCents.month);
      expect(t.price.year.totalCents).toBe(plan.priceCents.year);
    }
  });

  it("spreads the yearly price over twelve months", () => {
    const first = view.tiers[0]!;
    expect(first.price.month.perMonthCents).toBe(900);
    expect(first.price.year.perMonthCents).toBe(750); // $90 a year
  });

  it("works out the free months, trial and starting price", () => {
    expect(view.yearlyMonthsFree).toBe(2);
    expect(view.trialDays).toBe(DEFAULT_CATALOG.trial.days);
    expect(view.fromPrice).toBe("$9");
  });

  it("says no months are free when yearly costs twelve months", () => {
    const flat = createCatalog({
      plans: [{ id: "a", name: "A", monthlyEvents: 1, sites: 1, seats: 1, retentionMonths: 12, priceCents: { month: 1000, year: 12000 } }],
      trial: { days: 0, planId: "a" },
    });
    expect(pricingView(flat).yearlyMonthsFree).toBe(0);
  });

  it("labels retention in years when whole", () => {
    expect(retentionLabel(12)).toBe("1 year");
    expect(retentionLabel(48)).toBe("4 years");
    expect(retentionLabel(18)).toBe("18 months");
    expect(retentionLabel(1)).toBe("1 month");
  });
});

describe("heroData (sample dashboard)", () => {
  const size: Record<HeroRange, number> = { "7d": 7, "30d": 30, "12m": 12 };

  it.each(HERO_RANGES.map((r) => r.key))("gives one point per bucket for %s", (range) => {
    expect(heroData(range).points).toHaveLength(size[range]);
  });

  it("is the same on every call, so the server and the browser draw the same chart", () => {
    expect(heroData("30d")).toEqual(heroData("30d"));
  });

  it("adds up: totals match the points and rows never exceed the total", () => {
    for (const { key } of HERO_RANGES) {
      const d = heroData(key);
      expect(d.totals.visitors).toBe(d.points.reduce((s, p) => s + p.visitors, 0));
      expect(d.totals.pageviews).toBeGreaterThan(d.totals.visitors);
      expect(d.pages.reduce((s, r) => s + r.visitors, 0)).toBeLessThanOrEqual(d.totals.visitors);
      expect(d.sources.reduce((s, r) => s + r.visitors, 0)).toBeLessThanOrEqual(d.totals.visitors);
    }
  });

  it("tells a growth story: this period beats the one before", () => {
    for (const { key } of HERO_RANGES) {
      const d = heroData(key);
      expect(d.totals.visitors).toBeGreaterThan(d.previous.visitors);
      expect(d.totals.bounceRate).toBeLessThan(d.previous.bounceRate);
    }
  });

  it("labels days by date and months by name, with no month twice", () => {
    expect(heroData("7d").points.at(-1)!.label).toBe("Dec 7");
    const months = heroData("12m").points.map((p) => p.label);
    expect(months.at(-1)).toBe("Nov");
    expect(new Set(months).size).toBe(12);
  });

  it("ranks rows from most to fewest visitors", () => {
    const d = heroData("7d");
    for (const list of [d.pages, d.sources]) {
      for (let i = 1; i < list.length; i++) expect(list[i]!.visitors).toBeLessThanOrEqual(list[i - 1]!.visitors);
    }
  });
});

describe("SEO", () => {
  const env = { LOGBEAM_APP_URL: "https://logbeam.io" };

  it("lets search engines index the home page, with a canonical URL", () => {
    const meta = homeMetadata();
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(meta.alternates?.canonical).toBe("/");
    expect(meta.description?.length).toBeLessThanOrEqual(220);
  });

  it("describes the product and every plan as structured data", () => {
    const ld = homeJsonLd(env, DEFAULT_CATALOG) as { url: string; offers: { price: string }[] };
    expect(ld.url).toBe("https://logbeam.io");
    expect(ld.offers.map((o) => o.price)).toEqual(["9.00", "15.00", "29.00", "49.00", "79.00", "149.00"]);
  });

  it("escapes < so data can never close its script tag", () => {
    expect(jsonLdScript({ a: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });

  it("keeps crawlers out of the app and points them at the sitemap", () => {
    const r = robots(env);
    expect(r.sitemap).toBe("https://logbeam.io/sitemap.xml");
    expect(r.rules).toEqual([{ userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] }]);
    expect(PRIVATE_PATHS).toContain("/dashboard");
    expect(sitemap(env).map((e) => e.url)).toEqual(["https://logbeam.io/", "https://logbeam.io/privacy", "https://logbeam.io/terms"]);
  });
});

describe("content", () => {
  it("links the header only to sections on the page", () => {
    for (const n of NAV) expect(n.href).toMatch(/^\/#[a-z]+$/);
  });

  it("has distinct FAQ questions", () => {
    expect(new Set(FAQ.map((f) => f.q)).size).toBe(FAQ.length);
  });
});
