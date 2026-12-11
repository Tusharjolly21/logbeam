import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseInline } from "@/lib/inline-text";
import { publicPages } from "@/lib/marketing/public-pages";
import type { DocBlock } from "../docs/guides";
import { glossaryHubMetadata, glossaryJsonLd, glossaryTermMetadata, plainText } from "./seo";
import { GLOSSARY_CATEGORIES, GLOSSARY_HUB, GLOSSARY_TERMS, glossaryPath, glossaryTerm, relatedTerms, termsIn } from "./terms";

const texts = (b: DocBlock): string[] => (b.kind === "p" ? [b.text] : b.kind === "list" ? [...b.items] : b.kind === "table" ? b.rows.flat() : []);
const allText = (slug: string) => {
  const t = glossaryTerm(slug)!;
  const blocks = t.sections.flatMap((s) => s.blocks);
  return [t.term, t.question, t.description, t.definition, t.formula ?? "", ...blocks.flatMap(texts), ...blocks.flatMap((b) => (b.kind === "code" ? [b.code] : []))].join("\n");
};
/** The files cdn.logbeam.io really serves. */
const cdnFiles = readFileSync(new URL("../../../cdn/src/files.ts", import.meta.url), "utf8").match(/SCRIPT_FILES = \[([^\]]+)\]/)![1]!.match(/[a-z]+\.js/g)!;

describe("glossary terms", () => {
  it("have unique slugs, each findable", () => {
    expect(new Set(GLOSSARY_TERMS.map((t) => t.slug)).size).toBe(GLOSSARY_TERMS.length);
    for (const t of GLOSSARY_TERMS) expect(glossaryTerm(t.slug)).toBe(t);
    expect(glossaryTerm("nope")).toBeUndefined();
  });

  it("all sit in a listed group, and every group has at least three", () => {
    const listed = GLOSSARY_CATEGORIES.flatMap((c) => termsIn(c.id));
    expect(listed).toHaveLength(GLOSSARY_TERMS.length);
    for (const c of GLOSSARY_CATEGORIES) expect(termsIn(c.id).length, c.id).toBeGreaterThanOrEqual(3);
  });

  it("answer first: a question title, a definition that fits a snippet, a description that fits a result", () => {
    for (const t of GLOSSARY_TERMS) {
      expect(t.question.endsWith("?"), t.slug).toBe(true);
      expect(t.definition.length, t.slug).toBeGreaterThan(60);
      expect(t.definition.length, t.slug).toBeLessThanOrEqual(320);
      expect(t.description.length, t.slug).toBeGreaterThan(70);
      expect(t.description.length, t.slug).toBeLessThanOrEqual(160);
    }
  });

  it("each say how LogBeam counts or shows the term, with real content", () => {
    for (const t of GLOSSARY_TERMS) {
      expect(t.sections.some((s) => s.id === "in-logbeam"), t.slug).toBe(true);
      expect(new Set(t.sections.map((s) => s.id)).size, t.slug).toBe(t.sections.length);
      expect(allText(t.slug).split(/\s+/).length, t.slug).toBeGreaterThan(150);
    }
  });

  it("point to two or three other real terms, never themselves", () => {
    for (const t of GLOSSARY_TERMS) {
      expect(relatedTerms(t)).toHaveLength(t.related.length);
      expect(t.related.length).toBeGreaterThanOrEqual(2);
      expect(t.related).not.toContain(t.slug);
    }
  });

  it("link only to public pages", () => {
    const pages = new Set(publicPages().map((p) => p.path));
    for (const t of GLOSSARY_TERMS)
      for (const text of [t.definition, ...t.sections.flatMap((s) => s.blocks).flatMap(texts)])
        for (const r of parseInline(text)) if (r.kind === "link") expect(pages.has(r.href.split("#")[0]!), `${t.slug}: ${r.href}`).toBe(true);
  });

  it("only load scripts the CDN serves", () => {
    expect(cdnFiles).toContain("script.js");
    for (const t of GLOSSARY_TERMS)
      for (const [, file] of allText(t.slug).matchAll(/cdn\.logbeam\.io\/([a-z]+\.js)/g)) expect(cdnFiles, `${t.slug}: ${file}`).toContain(file);
  });

  it("keep LogBeam's words: goals are reached, never 'converted', and nothing about open source or npm", () => {
    for (const t of GLOSSARY_TERMS) {
      const text = allText(t.slug).toLowerCase();
      expect(text, t.slug).not.toMatch(/\bconverted\b/);
      expect(text, t.slug).not.toMatch(/open source|self-host|mit license|npm install|@logbeam\/script/);
    }
  });
});

describe("glossary pages", () => {
  it("are indexable with their own canonical address", () => {
    expect(glossaryHubMetadata().alternates?.canonical).toBe("/glossary");
    for (const t of GLOSSARY_TERMS) {
      const m = glossaryTermMetadata(t);
      expect(m.alternates?.canonical).toBe(glossaryPath(t));
      expect(m.robots).toEqual({ index: true, follow: true });
      expect(m.title).toEqual({ absolute: `${t.question} · LogBeam` });
    }
  });

  it("are all in the sitemap, hub first", () => {
    const pages = publicPages().map((p) => p.path);
    expect(pages).toContain(GLOSSARY_HUB.path);
    for (const t of GLOSSARY_TERMS) expect(pages).toContain(glossaryPath(t));
    expect(pages.indexOf(GLOSSARY_HUB.path)).toBeLessThan(pages.indexOf(glossaryPath(GLOSSARY_TERMS[0]!)));
  });

  it("describe the set and each term as structured data, in plain text", () => {
    const env = { LOGBEAM_APP_URL: "https://logbeam.io" };
    const hub = glossaryJsonLd(env)["@graph"] as Record<string, unknown>[];
    const set = hub.find((n) => n["@type"] === "DefinedTermSet")!;
    expect(set["@id"]).toBe("https://logbeam.io/glossary#terms");
    expect(set.hasDefinedTerm).toHaveLength(GLOSSARY_TERMS.length);

    const utm = glossaryTerm("utm-parameters")!;
    const page = glossaryJsonLd(env, utm)["@graph"] as Record<string, unknown>[];
    const term = page.find((n) => n["@type"] === "DefinedTerm")!;
    expect(term).toMatchObject({ name: "UTM parameters", url: "https://logbeam.io/glossary/utm-parameters", inDefinedTermSet: { "@id": "https://logbeam.io/glossary#terms" } });
    expect(term.description).not.toMatch(/`/);
    expect(page.find((n) => n["@type"] === "BreadcrumbList")).toBeDefined();
  });

  it("strip inline marks for structured data", () => {
    expect(plainText("Tags like `utm_source`, **bold** and [links](/glossary).")).toBe("Tags like utm_source, bold and links.");
  });
});
