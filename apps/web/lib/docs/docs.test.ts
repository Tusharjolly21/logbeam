import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BRAND_ICON_DATA } from "@/lib/icons/brand-icons.generated";
import { parseInline } from "@/lib/inline-text";
import { publicPages } from "@/lib/marketing/public-pages";
import { COMMON_SECTIONS, GUIDE_GROUPS, GUIDES, guide, guidePath, guidesOfKind, SCRIPT_SRC, type DocBlock, type DocSection } from "./guides";
import { docsJsonLd, guideMetadata, guideTitle } from "./seo";

const embed = readFileSync(new URL("../../../../packages/script/src/embed.ts", import.meta.url), "utf8");
/** The data-* attributes the script-tag build reads (`d.key`, `d.mode`, ...). */
const realAttributes = new Set([...embed.matchAll(/\bd\.([a-z]+)\b/g)].map((m) => `data-${m[1]}`));

const texts = (b: DocBlock): string[] => (b.kind === "p" ? [b.text] : b.kind === "list" ? [...b.items] : b.kind === "table" ? b.rows.flat() : []);
const codes = (sections: readonly DocSection[]) => sections.flatMap((s) => s.blocks).flatMap((b) => (b.kind === "code" ? [b.code] : []));
const allSections = [...GUIDES.flatMap((g) => g.setup), ...COMMON_SECTIONS];

describe("install guides", () => {
  it("have unique slugs and a guide for every framework the landing page names", () => {
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    expect(GUIDES.slice(0, 8).map((g) => g.name)).toEqual(["HTML", "Next.js", "React", "Vue", "Nuxt", "Svelte", "SvelteKit", "Astro"]);
    expect(GUIDES.filter((g) => g.kind === "builder").map((g) => g.name)).toEqual(["WordPress", "Shopify", "Webflow", "Framer", "Wix", "Squarespace", "Ghost", "Google Tag Manager"]);
    for (const g of GUIDES) expect(guide(g.slug)).toBe(g);
    expect(guide("nope")).toBeUndefined();
  });

  it("list every guide in exactly one group, frameworks first", () => {
    const grouped = GUIDE_GROUPS.flatMap((group) => guidesOfKind(group.kind));
    expect(grouped).toHaveLength(GUIDES.length);
    expect(new Set(grouped)).toEqual(new Set(GUIDES));
    expect(GUIDE_GROUPS.map((group) => group.kind)).toEqual(["framework", "builder"]);
  });

  it("use a bundled logo for every framework", () => {
    for (const g of GUIDES) expect(g.mark in BRAND_ICON_DATA).toBe(true);
  });

  it("keep section anchors unique on each page", () => {
    for (const g of GUIDES) {
      const ids = [...g.setup, ...COMMON_SECTIONS].map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("put the key on every snippet that loads the script", () => {
    for (const g of GUIDES) {
      const loaders = codes(g.setup).filter((c) => c.includes(SCRIPT_SRC));
      expect(loaders.length).toBeGreaterThan(0);
      for (const c of loaders) expect(c).toMatch(/data-key/);
    }
  });

  it("only mention attributes the script really reads", () => {
    expect(realAttributes).toEqual(new Set(["data-key", "data-mode", "data-consent", "data-endpoint", "data-dnt", "data-links"]));
    const mentioned = [...allSections.flatMap((s) => s.blocks).flatMap((b) => [...texts(b), ...(b.kind === "code" ? [b.code] : [])]).join("\n").matchAll(/data-([a-z]+)(?==|"|`|\b)/g)]
      .map((m) => `data-${m[1]}`)
      .filter((a) => a !== "data-astro"); // Astro's own data-astro-rerun, named to say not to use it
    for (const a of mentioned) expect(realAttributes.has(a), a).toBe(true);
  });

  it("only offer the script tag while @logbeam/script is not on npm", () => {
    for (const c of codes(allSections)) expect(c).not.toMatch(/@logbeam\/script|npm install/);
  });

  it("link only to public pages and to anchors that exist", () => {
    const pages = new Set(publicPages().map((p) => p.path));
    for (const s of allSections)
      for (const t of s.blocks.flatMap(texts))
        for (const r of parseInline(t)) if (r.kind === "link") expect(pages.has(r.href.split("#")[0]!), r.href).toBe(true);
  });

  it("each have a title, a canonical address and a description that fits a search result", () => {
    for (const g of GUIDES) {
      const m = guideMetadata(g);
      expect(m.alternates?.canonical).toBe(guidePath(g));
      expect(m.robots).toEqual({ index: true, follow: true });
      expect(g.description.length).toBeGreaterThan(70);
      expect(g.description.length).toBeLessThanOrEqual(160);
    }
    expect(guideTitle({ name: "Next.js" })).toBe("Add analytics to a Next.js site");
    expect(guideTitle({ name: "HTML" })).toBe("Add analytics to any website");
    expect(guideTitle({ name: "Astro" })).toBe("Add analytics to an Astro site");
    expect(guideTitle({ name: "Google Tag Manager", title: "Add analytics with Google Tag Manager" })).toBe("Add analytics with Google Tag Manager");
  });

  it("are all in the sitemap", () => {
    const pages = publicPages().map((p) => p.path);
    expect(pages).toContain("/docs");
    for (const g of GUIDES) expect(pages).toContain(guidePath(g));
  });
});

describe("docsJsonLd", () => {
  it("numbers the breadcrumbs and links the article to the product", () => {
    const ld = docsJsonLd({ LOGBEAM_APP_URL: "https://logbeam.io" }, [{ href: "/", label: "LogBeam" }, { href: "/docs", label: "Docs" }], { title: "T", description: "D", path: "/docs/install/html" }) as {
      "@graph": { "@type": string; itemListElement?: { position: number; item: string }[]; url?: string; about?: { "@id": string } }[];
    };
    const [crumbs, article] = ld["@graph"];
    expect(crumbs!.itemListElement!.map((i) => [i.position, i.item])).toEqual([
      [1, "https://logbeam.io/"],
      [2, "https://logbeam.io/docs"],
    ]);
    expect(article).toMatchObject({ "@type": "TechArticle", url: "https://logbeam.io/docs/install/html", about: { "@id": "https://logbeam.io/#software" } });
  });
});
