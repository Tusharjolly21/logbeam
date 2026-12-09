import type { Metadata } from "next";
import { siteUrl } from "../site-metadata";
import { guidePath, type InstallGuide } from "./guides";

type Env = Record<string, string | undefined>;

export const DOCS_HUB = {
  path: "/docs",
  title: "Install LogBeam",
  description: "Add privacy-friendly analytics to any site with one script tag: guides for HTML, Next.js, React, Vue, Nuxt, Svelte, SvelteKit and Astro, custom events and options.",
  lead: "One script tag, under 2 KB, no cookies. Pick your framework, or paste the tag into any page's `<head>`.",
} as const;

export const guideTitle = (g: Pick<InstallGuide, "name">) => `Add analytics to ${g.name === "HTML" ? "any website" : `a ${g.name} site`}`;

function pageMetadata(path: string, title: string, description: string): Metadata {
  const full = `${title} · LogBeam`;
  return {
    title: { absolute: full },
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: { type: "article", siteName: "LogBeam", title: full, description, url: path },
  };
}

export const docsHubMetadata = (): Metadata => pageMetadata(DOCS_HUB.path, DOCS_HUB.title, DOCS_HUB.description);
export const guideMetadata = (g: InstallGuide): Metadata => pageMetadata(guidePath(g), guideTitle(g), g.description);

/** BreadcrumbList for a docs page, plus a TechArticle for a guide. Absolute URLs from LOGBEAM_APP_URL. */
export function docsJsonLd(env: Env, crumbs: readonly { href: string; label: string }[], article?: { title: string; description: string; path: string }): Record<string, unknown> {
  const base = siteUrl(env).origin;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: `${base}${c.href}` })),
    },
  ];
  if (article) {
    graph.push({
      "@type": "TechArticle",
      headline: article.title,
      description: article.description,
      url: `${base}${article.path}`,
      inLanguage: "en",
      publisher: { "@id": `${base}/#organization` },
      about: { "@id": `${base}/#software` },
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}
