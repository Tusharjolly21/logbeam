import { describe, expect, it } from "vitest";
import { BRAND_ICON_DATA } from "@/lib/icons/brand-icons.generated";
import { buildUtmUrl, tidyValue, UTM_FIELDS, UTM_PRESETS, utmErrorText } from "./utm";

const tags = { utm_source: "newsletter", utm_medium: "email", utm_campaign: "spring-launch" };

describe("buildUtmUrl", () => {
  it("adds the tags in the standard order", () => {
    expect(buildUtmUrl("https://example.com/pricing", tags)).toEqual({
      ok: true,
      url: "https://example.com/pricing?utm_source=newsletter&utm_medium=email&utm_campaign=spring-launch",
    });
  });

  it("adds https:// when no scheme is given, and keeps the page's own query and fragment", () => {
    const r = buildUtmUrl("  example.com/blog?ref=home#top ", tags);
    expect(r).toEqual({ ok: true, url: "https://example.com/blog?ref=home&utm_source=newsletter&utm_medium=email&utm_campaign=spring-launch#top" });
  });

  it("replaces UTM tags already on the address instead of doubling them", () => {
    const r = buildUtmUrl("https://example.com/?utm_source=old&utm_term=x", tags);
    expect(r.ok && new URL(r.url).searchParams.getAll("utm_source")).toEqual(["newsletter"]);
    expect(r.ok && new URL(r.url).searchParams.has("utm_term")).toBe(false);
  });

  it("tidies values and leaves empty optional fields out", () => {
    const r = buildUtmUrl("https://example.com", { ...tags, utm_campaign: " Spring  Launch ", utm_content: "Header Button", utm_term: "" });
    expect(r).toEqual({ ok: true, url: "https://example.com/?utm_source=newsletter&utm_medium=email&utm_campaign=spring-launch&utm_content=header-button" });
  });

  it("encodes characters that are not safe in a URL", () => {
    const r = buildUtmUrl("https://example.com", { ...tags, utm_campaign: "50%&more" });
    expect(r.ok && new URL(r.url).searchParams.get("utm_campaign")).toBe("50%&more");
  });

  it("names every missing required field and a bad address together", () => {
    expect(buildUtmUrl("", {})).toEqual({ ok: false, errors: ["missing_url", "utm_source", "utm_medium", "utm_campaign"] });
    expect(buildUtmUrl("not a url", tags)).toEqual({ ok: false, errors: ["bad_url"] });
    expect(buildUtmUrl("javascript:alert(1)", tags)).toEqual({ ok: false, errors: ["bad_url"] });
    expect(buildUtmUrl("ftp://example.com", tags)).toEqual({ ok: false, errors: ["bad_url"] });
  });

  it("has words for every error", () => {
    for (const e of ["missing_url", "bad_url", ...UTM_FIELDS] as const) expect(utmErrorText(e)).toMatch(/\.$/);
  });
});

describe("tidyValue", () => {
  it("lower-cases and joins words with hyphens", () => {
    expect(tidyValue("  Black Friday 2026 ")).toBe("black-friday-2026");
  });
});

describe("UTM_PRESETS", () => {
  it("draws every preset with a bundled logo or an icon, never a letter tile", () => {
    for (const p of UTM_PRESETS) expect(p.mark ? p.mark in BRAND_ICON_DATA : Boolean(p.icon)).toBe(true);
  });

  it("tags paid Facebook ads apart from free posts", () => {
    expect(UTM_PRESETS.find((p) => p.id === "facebook-ads")).toMatchObject({ source: "facebook", medium: "paid_social" });
    expect(UTM_PRESETS.find((p) => p.id === "facebook")).toMatchObject({ source: "facebook", medium: "social" });
  });

  it("uses tidy values and distinct ids", () => {
    expect(new Set(UTM_PRESETS.map((p) => p.id)).size).toBe(UTM_PRESETS.length);
    for (const p of UTM_PRESETS) expect([tidyValue(p.source), tidyValue(p.medium)]).toEqual([p.source, p.medium]);
  });
});

describe("UTM builder page", () => {
  it("is indexed at its own address with a title people search for", async () => {
    const { UTM_PAGE, utmMetadata } = await import("./utm-guide");
    const meta = utmMetadata();
    expect(meta.alternates?.canonical).toBe(UTM_PAGE.path);
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect((meta.title as { absolute: string }).absolute).toMatch(/^Free UTM Builder/);
    expect(meta.description!.length).toBeLessThanOrEqual(160);
  });

  it("explains Meta's dynamic URL parameters for Facebook ads", async () => {
    const { UTM_PAGE, UTM_SECTIONS } = await import("./utm-guide");
    expect(UTM_PAGE.metaTitle).toMatch(/Facebook ads/);
    const text = JSON.stringify(UTM_SECTIONS.find((s) => s.id === "facebook-ads"));
    for (const p of ["{{campaign.name}}", "{{adset.name}}", "{{ad.name}}", "{{campaign.id}}", "utm_medium=paid_social"]) expect(text).toContain(p);
  });

  it("marks the tool as free and puts exactly the visible questions in the FAQPage", async () => {
    const { UTM_FAQ, UTM_SECTIONS, utmJsonLd } = await import("./utm-guide");
    const graph = (utmJsonLd({ LOGBEAM_APP_URL: "https://logbeam.io" }) as { "@graph": Record<string, unknown>[] })["@graph"];
    expect(graph.map((n) => n["@type"])).toEqual(["BreadcrumbList", "WebApplication", "FAQPage"]);
    expect(graph[1]).toMatchObject({ isAccessibleForFree: true, url: "https://logbeam.io/tools/utm-builder" });
    const faq = graph[2] as { mainEntity: { name: string }[] };
    expect(faq.mainEntity.map((q) => q.name)).toEqual(UTM_FAQ.map((f) => f.q));
    const shown = UTM_SECTIONS.find((s) => s.id === "questions")!.blocks.map((b) => (b.kind === "p" ? b.text : ""));
    for (const f of UTM_FAQ) expect(shown.some((t) => t.includes(f.q) && t.includes(f.a))).toBe(true);
  });
});
