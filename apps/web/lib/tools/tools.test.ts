import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { DocBlock, DocSection } from "@/lib/docs/guides";
import { parseInline } from "@/lib/inline-text";
import { publicPages } from "@/lib/marketing/public-pages";
import { AB_TEST_FAQ, AB_TEST_PAGE, AB_TEST_SECTIONS, abTestJsonLd, abTestMetadata } from "./ab-test-guide";
import { AI_CRAWLER_FAQ, AI_CRAWLER_PAGE, AI_CRAWLER_SECTIONS, aiCrawlerJsonLd, aiCrawlerMetadata } from "./ai-crawler-guide";
import { abErrorText, abVerdict, rateErrorText, runAdvice, sampleErrorText } from "./calc-words";
import { moreToolsSection, TOOLS } from "./catalog";
import { CONVERSION_RATE_FAQ, CONVERSION_RATE_PAGE, CONVERSION_RATE_SECTIONS, conversionRateJsonLd, conversionRateMetadata } from "./conversion-rate-guide";
import { SAMPLE_SIZE_FAQ, SAMPLE_SIZE_PAGE, SAMPLE_SIZE_SECTIONS, sampleSizeJsonLd, sampleSizeMetadata } from "./sample-size-guide";
import { abTest, conversionRate, formatCount, formatPercent, formatPValue, sampleSize, type AbResult } from "./stats";
import { TOOLS_HUB, toolsHubMetadata, type ToolFaq, type ToolPageInfo } from "./tool-page";
import { UTM_FAQ, UTM_PAGE, UTM_SECTIONS, utmJsonLd, utmMetadata } from "./utm-guide";

const texts = (b: DocBlock): string[] => (b.kind === "p" ? [b.text] : b.kind === "list" ? [...b.items] : b.kind === "table" ? b.rows.flat() : []);

interface Case {
  info: ToolPageInfo;
  faq: readonly ToolFaq[];
  sections: readonly DocSection[];
  metadata: () => ReturnType<typeof utmMetadata>;
  jsonLd: (env: Record<string, string | undefined>) => Record<string, unknown>;
}

const CASES: Case[] = [
  { info: UTM_PAGE, faq: UTM_FAQ, sections: UTM_SECTIONS, metadata: utmMetadata, jsonLd: utmJsonLd },
  { info: CONVERSION_RATE_PAGE, faq: CONVERSION_RATE_FAQ, sections: CONVERSION_RATE_SECTIONS, metadata: conversionRateMetadata, jsonLd: conversionRateJsonLd },
  { info: AB_TEST_PAGE, faq: AB_TEST_FAQ, sections: AB_TEST_SECTIONS, metadata: abTestMetadata, jsonLd: abTestJsonLd },
  { info: SAMPLE_SIZE_PAGE, faq: SAMPLE_SIZE_FAQ, sections: SAMPLE_SIZE_SECTIONS, metadata: sampleSizeMetadata, jsonLd: sampleSizeJsonLd },
  { info: AI_CRAWLER_PAGE, faq: AI_CRAWLER_FAQ, sections: AI_CRAWLER_SECTIONS, metadata: aiCrawlerMetadata, jsonLd: aiCrawlerJsonLd },
];

describe("free tool pages", () => {
  it("list every tool once, each with its own route and share image", () => {
    expect(CASES.map((c) => c.info.path).sort()).toEqual(TOOLS.map((t) => t.path).sort());
    expect(new Set(TOOLS.map((t) => t.path)).size).toBe(TOOLS.length);
    for (const t of [TOOLS_HUB, ...TOOLS]) {
      const dir = new URL(`../../app${t.path}/`, import.meta.url);
      expect(existsSync(new URL("page.tsx", dir)), t.path).toBe(true);
      expect(existsSync(new URL("opengraph-image.tsx", dir)), t.path).toBe(true);
    }
  });

  it("are all in the sitemap, after the hub", () => {
    const paths = publicPages().map((p) => p.path);
    const hub = paths.indexOf(TOOLS_HUB.path);
    expect(hub).toBeGreaterThan(-1);
    for (const t of TOOLS) expect(paths.indexOf(t.path)).toBeGreaterThan(hub);
  });

  it.each(CASES)("$info.path is indexed with a search title and a short description", ({ info, metadata }) => {
    const meta = metadata();
    expect(meta.alternates?.canonical).toBe(info.path);
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect((meta.title as { absolute: string }).absolute).toMatch(/ · LogBeam$/);
    expect((meta.title as { absolute: string }).absolute.length).toBeLessThanOrEqual(70);
    expect(meta.description!.length).toBeGreaterThanOrEqual(110);
    expect(meta.description!.length).toBeLessThanOrEqual(160);
  });

  it.each(CASES)("$info.path marks the tool free and repeats exactly the visible questions", ({ info, faq, sections, jsonLd }) => {
    const graph = (jsonLd({ LOGBEAM_APP_URL: "https://logbeam.io" }) as { "@graph": Record<string, unknown>[] })["@graph"];
    expect(graph.map((n) => n["@type"])).toEqual(["BreadcrumbList", "WebApplication", "FAQPage"]);
    expect(graph[1]).toMatchObject({ isAccessibleForFree: true, url: `https://logbeam.io${info.path}`, name: info.appName });
    const crumbs = (graph[0] as { itemListElement: { name: string }[] }).itemListElement.map((c) => c.name);
    expect(crumbs).toEqual(["LogBeam", "Free tools", info.label]);
    expect((graph[2] as { mainEntity: { name: string }[] }).mainEntity.map((q) => q.name)).toEqual(faq.map((f) => f.q));
    const shown = sections.find((s) => s.id === "questions")!.blocks.flatMap(texts);
    for (const f of faq) expect(shown.some((t) => t.includes(f.q) && t.includes(f.a))).toBe(true);
  });

  it.each(CASES)("$info.path links only to public pages, and to the other tools", ({ info, sections }) => {
    const pages = new Set(publicPages().map((p) => p.path));
    for (const text of [...sections, moreToolsSection(info.path)].flatMap((s) => s.blocks).flatMap(texts))
      for (const r of parseInline(text)) if (r.kind === "link") expect(pages.has(r.href.split("#")[0]!), `${info.path}: ${r.href}`).toBe(true);
    const more = moreToolsSection(info.path).blocks.flatMap(texts).join("\n");
    for (const t of TOOLS) expect(more.includes(`](${t.path})`)).toBe(t.path !== info.path);
  });

  it("make no open-source or npm claims", () => {
    for (const c of CASES) {
      const all = [c.info.description, c.info.lead, ...c.sections.flatMap((s) => s.blocks).flatMap((b) => (b.kind === "code" ? [b.code] : texts(b)))].join("\n");
      expect(all).not.toMatch(/open.source|self-host|\bMIT\b|npm install/i);
    }
  });

  it("have a hub that is indexed at /tools", () => {
    const meta = toolsHubMetadata();
    expect(meta.alternates?.canonical).toBe("/tools");
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(meta.description!.length).toBeLessThanOrEqual(160);
  });
});

describe("worked examples match the calculators", () => {
  const rowsOf = (sections: readonly DocSection[], id: string) => sections.find((s) => s.id === id)!.blocks.flatMap((b) => (b.kind === "table" ? b.rows : []));
  const prose = (sections: readonly DocSection[], id: string) => sections.find((s) => s.id === id)!.blocks.flatMap(texts).join("\n");

  it("conversion rate: the table and the ranges", () => {
    for (const [v, c, rate] of rowsOf(CONVERSION_RATE_SECTIONS, "formula")) {
      const r = conversionRate(Number(v!.replace(/,/g, "")), Number(c!.replace(/,/g, "")));
      expect(r.ok && formatPercent(r.value.rate)).toBe(rate);
    }
    const text = prose(CONVERSION_RATE_SECTIONS, "range");
    for (const [v, c] of [[850, 17], [25000, 1125]] as const) {
      const r = conversionRate(v, c);
      if (!r.ok) throw new Error("bad example");
      expect(text).toContain(`${formatPercent(r.value.low, 1)} to ${formatPercent(r.value.high, 1)}`);
    }
  });

  it("A/B test: rates, uplift, p-value and verdict", () => {
    for (const [, a, b, uplift, p, verdict] of rowsOf(AB_TEST_SECTIONS, "example")) {
      const [ac, av] = a!.split(" (")[0]!.split(" / ").map((n) => Number(n.replace(/,/g, "")));
      const [bc, bv] = b!.split(" (")[0]!.split(" / ").map((n) => Number(n.replace(/,/g, "")));
      const r = abTest({ visitors: av!, conversions: ac! }, { visitors: bv!, conversions: bc! });
      if (!r.ok) throw new Error("bad example");
      expect(a).toContain(`(${formatPercent(r.value.rateA)})`);
      expect(b).toContain(`(${formatPercent(r.value.rateB)})`);
      expect(uplift).toBe(`+${Math.round(r.value.uplift! * 100)}%`);
      expect(p).toBe(formatPValue(r.value.pValue));
      expect(verdict).toBe(r.value.significant ? "Significant" : "Not yet significant");
    }
  });

  it("sample size: the table and the worked example", () => {
    for (const [base, lift, n] of rowsOf(SAMPLE_SIZE_SECTIONS, "example")) {
      const r = sampleSize({ baselinePercent: parseFloat(base!), effectPercent: parseFloat(lift!) });
      expect(r.ok && formatCount(r.value.perVariant)).toBe(n);
    }
    const r = sampleSize({ baselinePercent: 5, effectPercent: 20, dailyVisitors: 1000 });
    if (!r.ok) throw new Error("bad example");
    const text = prose(SAMPLE_SIZE_SECTIONS, "example");
    expect(text).toContain(`**${formatCount(r.value.perVariant)} visitors**`);
    expect(text).toContain(formatCount(r.value.total));
    expect(text).toContain(`**${r.value.days} days**`);
  });
});

describe("calculator words", () => {
  const result = (over: Partial<AbResult>): AbResult => ({
    rateA: 0.03,
    rateB: 0.04,
    uplift: 1 / 3,
    z: 2.7,
    pValue: 0.0065,
    significant: true,
    confidence: 0.95,
    diffLow: 0.003,
    diffHigh: 0.017,
    smallSample: false,
    ...over,
  });

  it("names the winner, or says it is too early", () => {
    expect(abVerdict(result({}))).toMatchObject({ tone: "win", headline: "B is the winner" });
    expect(abVerdict(result({})).detail).toContain("33.3% higher than A's");
    expect(abVerdict(result({ rateB: 0.02, uplift: -1 / 3 }))).toMatchObject({ tone: "loss", headline: "A is the winner" });
    const unsure = abVerdict(result({ significant: false, pValue: 0.052 }));
    expect(unsure).toMatchObject({ tone: "unsure", headline: "Not significant yet" });
    expect(unsure.detail).toContain("p = 0.052");
    expect(abVerdict(result({ rateA: 0, uplift: null })).detail).toContain("against 0% for A");
  });

  it("has a full sentence for every error", () => {
    for (const e of ["visitors", "conversions", "too_many"] as const) expect(rateErrorText(e)).toMatch(/\.$/);
    for (const e of ["a_visitors", "a_conversions", "a_too_many", "b_visitors", "b_conversions", "b_too_many", "no_variation"] as const) expect(abErrorText(e)).toMatch(/\.$/);
    for (const e of ["baseline", "effect", "out_of_range", "daily"] as const) expect(sampleErrorText(e)).toMatch(/\.$/);
  });

  it("rounds test length up to whole weeks", () => {
    expect(runAdvice(3)).toBe("Run it for one full week.");
    expect(runAdvice(7)).toBe("Run it for one full week.");
    expect(runAdvice(17)).toBe("Run it for 3 full weeks.");
  });
});
