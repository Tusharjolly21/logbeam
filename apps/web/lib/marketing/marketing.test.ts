import { createCatalog, DEFAULT_CATALOG } from "@logbeam/billing";
import { DEMO_LINK } from "../demo/public-demo";
import { describe, expect, it } from "vitest";
import { FAQ, NAV } from "./content";
import { HERO_RANGES, heroData, type HeroRange } from "./demo";
import { pricingView, retentionLabel } from "./pricing";
import { NOINDEX_SOURCES } from "./crawl-rules";
import { llmsTxt } from "./llms";
import { CORE_PAGES, publicPages } from "./public-pages";
import { authMetadata, homeJsonLd, homeMetadata, jsonLdScript, PRIVATE_PATHS, robots, sitemap } from "./seo";
import { LAUNCH } from "./launch";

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
      trial: { days: 0 },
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

  it("aims the home page at the phrase people search for, in lengths Google shows whole", () => {
    const meta = homeMetadata();
    const title = (meta.title as { absolute: string }).absolute;
    expect(title).toContain("Google Analytics alternative");
    expect(title.length).toBeLessThanOrEqual(60);
    expect(meta.description!.length).toBeLessThanOrEqual(160);
  });

  type Node = Record<string, unknown> & { "@type": string };
  const graph = (faq = FAQ) => (homeJsonLd(env, DEFAULT_CATALOG, faq) as { "@graph": Node[] })["@graph"];
  const node = (type: string) => graph().find((n) => n["@type"] === type)!;

  it("describes the company, the site, the product with every plan, and the FAQ as one graph", () => {
    expect(graph().map((n) => n["@type"])).toEqual(["Organization", "WebSite", "SoftwareApplication", "FAQPage"]);
    const app = node("SoftwareApplication") as unknown as { url: string; offers: { price: string }[]; publisher: { "@id": string } };
    expect(app.url).toBe("https://logbeam.io");
    expect(app.offers.map((o) => o.price)).toEqual(["9.00", "15.00", "29.00", "49.00", "79.00", "149.00"]);
    expect(app.publisher["@id"]).toBe(node("Organization")["@id"]);
    expect(node("Organization")).toMatchObject({ url: "https://logbeam.io", email: "hello@logbeam.io", logo: { url: "https://logbeam.io/icons/icon-512.png" } });
  });

  it("states the trial length the billing catalog gives", () => {
    const trial = FAQ.find((f) => f.q === "How does the free trial work?")!;
    expect(trial.a).toContain(`${DEFAULT_CATALOG.trial.days}-day free trial`);
  });

  it("puts exactly the visible FAQ in the FAQPage, and leaves it out when there is none", () => {
    const faq = node("FAQPage") as unknown as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    expect(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(FAQ.map((f) => [f.q, f.a]));
    expect(graph([]).some((n) => n["@type"] === "FAQPage")).toBe(false);
  });

  it("escapes < so data can never close its script tag", () => {
    expect(jsonLdScript({ a: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });

  it("keeps crawlers out of the app, lets them reach icons, and points them at the sitemap", () => {
    const r = robots(env);
    expect(r.sitemap).toBe("https://logbeam.io/sitemap.xml");
    expect(r.rules).toEqual([{ userAgent: "*", allow: ["/", "/api/icons/"], disallow: [...PRIVATE_PATHS] }]);
    expect(PRIVATE_PATHS).toContain("/dashboard");
  });

  it("lets link-preview bots fetch share links, which carry noindex instead", () => {
    for (const p of ["/share", "/recap"]) {
      expect(PRIVATE_PATHS.some((d) => p.startsWith(d.replace(/\/$/, "")))).toBe(false);
      expect(NOINDEX_SOURCES).toContain(`${p}/:path*`);
    }
  });

  it("lists every public page in the sitemap, none of them private", () => {
    expect(sitemap(env).map((e) => e.url)).toEqual(publicPages().map((p) => `https://logbeam.io${p.path}`));
    for (const p of publicPages()) expect(PRIVATE_PATHS.some((d) => p.path.startsWith(d))).toBe(false);
    expect(new Set(publicPages().map((p) => p.path)).size).toBe(publicPages().length);
    expect(sitemap(env).find((e) => e.url.endsWith("/privacy"))?.lastModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("indexes sign-up (or the waitlist while it runs) and log-in with their own canonical address", () => {
    for (const path of [LAUNCH.startPage.path, "/login"] as const) {
      const m = authMetadata({ path, title: "T", description: "D" });
      expect(m).toMatchObject({ robots: { index: true, follow: true }, alternates: { canonical: path }, title: { absolute: "T · LogBeam" } });
      expect(CORE_PAGES.some((p) => p.path === path)).toBe(true);
    }
  });
});

describe("llms.txt", () => {
  const txt = llmsTxt({ LOGBEAM_APP_URL: "https://logbeam.io" }, DEFAULT_CATALOG);

  it("is Markdown with a title, a summary quote and a link for every public page", () => {
    expect(txt.startsWith("# LogBeam\n\n> ")).toBe(true);
    for (const p of publicPages()) expect(txt).toContain(`](https://logbeam.io${p.path})`);
  });

  it("lists every plan's price from the catalog and every FAQ answer", () => {
    expect(txt).toContain("- 300K events a month: $9 a month");
    for (const f of FAQ) expect(txt).toContain(f.a);
  });

  it("makes no open-source claim while the source is private", () => {
    expect(txt.toLowerCase()).not.toMatch(/open source|self-host|mit license|github(?![ -]copilot)|@logbeam\/script/);
  });
});

describe("content", () => {
  it("links the header to sections on the home page and to public pages", () => {
    const pages = new Set(publicPages().map((p) => p.path));
    for (const n of NAV) expect(/^\/#[a-z]+$/.test(n.href) || pages.has(n.href) || n.href === DEMO_LINK).toBe(true);
    expect(NAV.some((n) => n.href === "/docs")).toBe(true);
  });

  it("has distinct FAQ questions", () => {
    expect(new Set(FAQ.map((f) => f.q)).size).toBe(FAQ.length);
  });

  it("answers the questions people search before switching, and claims no open source while the code is private", () => {
    const qs = FAQ.map((f) => f.q).join("\n");
    for (const topic of ["Google Analytics", "cookie", "GDPR", "slow down", "ChatGPT", "AI crawlers", "import" ]) expect(qs.toLowerCase()).toContain(topic.toLowerCase());
    expect(FAQ.map((f) => f.a).join(" ")).not.toMatch(/open source|self-host|MIT license/i);
  });
});
