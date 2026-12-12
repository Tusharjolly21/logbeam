import type { Metadata } from "next";
import { siteUrl } from "../site-metadata";
import { AGENTS_HUB, agentPath, type AgentPage } from "./agents";
import { guidePath, type InstallGuide } from "./guides";
import { topicPath, type TopicPage } from "./topics";

type Env = Record<string, string | undefined>;

export const DOCS_HUB = {
  path: "/docs",
  title: "Install LogBeam",
  description: "Add privacy-friendly analytics to any site with one script tag: guides for Next.js, React, WordPress, Shopify, Webflow and 20 more, plus custom events and options.",
  lead: "One script tag, under 2 KB, no cookies. Pick your framework or site builder, or paste the tag into any page's `<head>`.",
} as const;

/** "Add analytics to a Next.js site", "an Astro site"; a guide can name its own title where that reads wrong. */
export function guideTitle(g: Pick<InstallGuide, "name" | "title">): string {
  if (g.title) return g.title;
  if (g.name === "HTML") return "Add analytics to any website";
  return `Add analytics to ${/^[AEIOU]/.test(g.name) ? "an" : "a"} ${g.name} site`;
}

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
export const agentsHubMetadata = (): Metadata => pageMetadata(AGENTS_HUB.path, AGENTS_HUB.metaTitle, AGENTS_HUB.description);
export const agentMetadata = (a: AgentPage): Metadata => pageMetadata(agentPath(a), a.title, a.description);

/** Breadcrumbs for the agent pages. */
export const agentCrumbs = (a?: AgentPage) => [
  { href: "/", label: "LogBeam" },
  { href: DOCS_HUB.path, label: "Docs" },
  { href: AGENTS_HUB.path, label: "AI agents" },
  ...(a ? [{ href: agentPath(a), label: a.name }] : []),
];
export const topicMetadata = (t: TopicPage): Metadata => pageMetadata(topicPath(t), t.title, t.description);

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
