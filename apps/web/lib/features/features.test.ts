import { createElement } from "react";
import { DEMO_LINK } from "@/lib/demo/public-demo";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FeaturePageView } from "@/components/features/feature-page";
import { SiteFooter } from "@/components/landing/site-footer";
import { COMPETITORS, comparePath } from "../compare/competitors";
import { publicPages } from "../marketing/public-pages";
import { FEATURES, FEATURES_HUB, feature, featurePath } from "./pages";
import { featureJsonLd, featureMetadata, featuresHubMetadata } from "./seo";

const env = { LOGBEAM_APP_URL: "https://logbeam.io" };
const words = (s: string) => s.toLowerCase().replace(/-/g, " ");
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const allText = (f: (typeof FEATURES)[number]) =>
  JSON.stringify([f.metaTitle, f.description, f.title, f.lead, f.tagline, f.points, f.sections, f.faq]);

describe("feature pages", () => {
  it("each has its own address, name, search phrase and title", () => {
    for (const key of ["slug", "name", "short", "keyword", "metaTitle", "title"] as const) {
      expect(new Set(FEATURES.map((f) => f[key])).size).toBe(FEATURES.length);
    }
    for (const f of FEATURES) {
      expect(f.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(f.short.length, f.short).toBeLessThanOrEqual(12);
    }
  });

  it("puts the phrase people search for in the title tag and the heading or lead", () => {
    for (const f of FEATURES) {
      expect(words(f.metaTitle)).toContain(words(f.keyword));
      expect(words(`${f.title} ${f.lead}`)).toContain(words(f.keyword));
    }
  });

  it("keeps titles and descriptions short enough to show in full in search results", () => {
    for (const f of [...FEATURES, FEATURES_HUB]) {
      expect(`${f.metaTitle} · LogBeam`.length, f.metaTitle).toBeLessThanOrEqual(68);
      expect(f.description.length, f.description).toBeGreaterThanOrEqual(110);
      expect(f.description.length, f.description).toBeLessThanOrEqual(160);
    }
  });

  it("is indexed at its own canonical address", () => {
    for (const f of FEATURES) {
      expect(featureMetadata(f)).toMatchObject({
        title: { absolute: `${f.metaTitle} · LogBeam` },
        alternates: { canonical: featurePath(f) },
        robots: { index: true, follow: true },
      });
    }
    expect(featuresHubMetadata()).toMatchObject({ alternates: { canonical: "/features" }, robots: { index: true } });
  });

  it("has seven pages, which the hub's grid is laid out for", () => {
    expect(FEATURES).toHaveLength(7);
  });

  it("is in the sitemap, hub first", () => {
    const paths = publicPages().map((p) => p.path);
    expect(paths).toContain(FEATURES_HUB.path);
    for (const f of FEATURES) expect(paths).toContain(featurePath(f));
    expect(paths.indexOf(FEATURES_HUB.path)).toBeLessThan(paths.indexOf(featurePath(FEATURES[0]!)));
  });

  it("answers at least three distinct questions and makes three points", () => {
    for (const f of FEATURES) {
      expect(f.faq.length).toBeGreaterThanOrEqual(3);
      expect(new Set(f.faq.map((q) => q.q)).size).toBe(f.faq.length);
      expect(f.points).toHaveLength(3);
    }
  });

  it("keeps the share image's line short enough for one line", () => {
    for (const f of FEATURES) expect(f.tagline.length, f.tagline).toBeLessThanOrEqual(26);
  });

  it("links on to other features and only to pages that exist", () => {
    const pages = new Set(publicPages().map((p) => p.path));
    for (const f of FEATURES) {
      expect(f.related.length).toBeGreaterThanOrEqual(2);
      for (const r of f.related) {
        expect(feature(r), r).toBeDefined();
        expect(r).not.toBe(f.slug);
      }
      for (const [, href] of f.links) expect(pages.has(href.split("#")[0]!), href).toBe(true);
    }
  });

  it("answers the searches Google already shows these pages for (Search Console, Dec 2026)", () => {
    // Each phrase is a query logbeam.io got impressions for; the page it landed on should say it in so many words.
    const shown: readonly (readonly [string, string])[] = [
      ["ai-search-analytics", "perplexity"],
      ["ai-search-analytics", "source"],
      ["ai-search-analytics", "ai overview"],
      ["ai-crawler-tracking", "ai crawler logs"],
      ["funnel-analysis", "drop off analysis"],
    ];
    for (const [slug, phrase] of shown) {
      const f = feature(slug)!;
      expect(words(`${f.description} ${f.sections.map((s) => s.title).join(" ")}`), `${slug}: ${phrase}`).toContain(phrase);
    }
  });

  it("makes no claim the private repository can't back", () => {
    for (const f of FEATURES) expect(allText(f)).not.toMatch(/open source|self-host|mit license|npm install|@logbeam\/script/i);
  });

  it("gives search engines the breadcrumbs and the same questions the page shows", () => {
    for (const f of FEATURES) {
      const graph = featureJsonLd(env, f)["@graph"] as { "@type": string; itemListElement?: unknown[]; mainEntity?: { name: string; acceptedAnswer: { text: string } }[] }[];
      expect(graph.find((n) => n["@type"] === "BreadcrumbList")?.itemListElement).toHaveLength(3);
      expect(graph.find((n) => n["@type"] === "WebPage")).toBeDefined();
      const faq = graph.find((n) => n["@type"] === "FAQPage")!;
      expect(faq.mainEntity!.map((q) => q.name)).toEqual(f.faq.map((q) => q.q));
      expect(faq.mainEntity!.map((q) => q.acceptedAnswer.text)).toEqual(f.faq.map((q) => q.a));
    }
  });
});

describe("feature page view", () => {
  for (const f of FEATURES) {
    it(`${f.slug}: shows the heading, every question and answer, and links only to real pages`, () => {
      const html = renderToStaticMarkup(createElement(FeaturePageView, { f, trialDays: 14 }));
      const text = decode(html);
      expect(html.match(/<h1[^>]*>([^<]+)<\/h1>/)?.[1] && decode(html.match(/<h1[^>]*>([^<]+)<\/h1>/)![1]!)).toBe(f.title);
      for (const q of f.faq) {
        expect(text).toContain(q.q);
        expect(text).toContain(q.a);
      }
      const pages = new Set(publicPages().map((p) => p.path));
      const allowed = new Set([...pages, DEMO_LINK, "/#features", "/#install", "/#pricing", "/#faq", "/privacy#cookies", "#main"]);
      for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
        if (href!.startsWith("#")) continue;
        expect(allowed.has(href!), href).toBe(true);
      }
      for (const r of f.related) expect(html).toContain(`href="/features/${r}"`);
      for (const c of COMPETITORS) expect(html).toContain(`href="${comparePath(c)}"`);
    });
  }

  it("lists every feature in the footer", () => {
    const footer = renderToStaticMarkup(createElement(SiteFooter));
    for (const f of FEATURES) expect(footer).toContain(`href="${featurePath(f)}"`);
  });
});

describe("links into the feature pages", () => {
  it("are on the landing page's feature cards, with the search phrase as the link text", async () => {
    const { Features } = await import("@/components/landing/features");
    const html = renderToStaticMarkup(createElement(Features));
    for (const slug of ["realtime-analytics", "cookieless-analytics", "revenue-attribution", "funnel-analysis", "ai-crawler-tracking", "mcp-analytics"]) {
      const f = feature(slug)!;
      expect(html).toContain(`href="${featurePath(f)}"`);
      expect(decode(html.replace(/<!-- -->/g, ""))).toContain(`Learn about ${f.keyword}`);
    }
  });

  it("are on every docs, tool and comparison page", async () => {
    const { FeatureLinks } = await import("@/components/features/feature-links");
    const html = renderToStaticMarkup(createElement(FeatureLinks));
    for (const f of FEATURES) expect(html).toContain(`href="${featurePath(f)}"`);
    const { readFileSync } = await import("node:fs");
    for (const file of ["components/docs/docs-page.tsx", "components/compare/compare-page.tsx"]) {
      expect(readFileSync(file, "utf8")).toContain("<FeatureLinks");
    }
  });
});
