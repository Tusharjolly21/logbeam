import type { MetadataRoute } from "next";
import { comparePath, compareTitle, COMPETITORS } from "../compare/competitors";
import { COMPARE_HUB } from "../compare/seo";
import { AGENTS, AGENTS_HUB, agentPath } from "../docs/agents";
import { GUIDES, guidePath } from "../docs/guides";
import { DOCS_HUB, guideTitle } from "../docs/seo";
import { TOPICS, topicPath } from "../docs/topics";
import { FEATURES, FEATURES_HUB, featurePath } from "../features/pages";
import { GLOSSARY_HUB, GLOSSARY_TERMS, glossaryPath } from "../glossary/terms";
import { LEGAL_UPDATED } from "../legal/content";
import { LAUNCH } from "./launch";
import { ABOUT_PAGE } from "./about";
import { CONTACT_PAGE } from "./contact-page";
import { PRICING_PAGE } from "./pricing-page";
import { TOOLS } from "../tools/catalog";
import { TOOLS_HUB } from "../tools/tool-page";

/**
 * Every page that search engines should find, in one list: the sitemap and llms.txt are built from it, and a
 * test checks that each one's metadata says `index: true` with a matching canonical address. Pages behind a
 * sign-in or reached from a one-off link never go here (the root layout marks every page `noindex` unless the
 * page says otherwise).
 */
export interface PublicPage {
  /** Absolute path, no trailing slash except the home page. */
  path: string;
  /** Short name for llms.txt and link lists. */
  name: string;
  /** One sentence on what the page holds, for llms.txt. */
  summary: string;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
  /** ISO date of the last change in substance, when the page knows it. */
  lastModified?: string;
}

export const CORE_PAGES: readonly PublicPage[] = [
  { path: "/", name: "Home", summary: "What LogBeam does, how to install it, pricing and FAQ.", changeFrequency: "weekly", priority: 1 },
  { path: PRICING_PAGE.path, name: "Pricing", summary: PRICING_PAGE.description, changeFrequency: "monthly", priority: 0.9 },
  { ...LAUNCH.startPage, changeFrequency: "monthly", priority: 0.6 },
  { path: "/login", name: "Log in", summary: "Log in to an existing LogBeam account.", changeFrequency: "yearly", priority: 0.2 },
  { path: "/privacy", name: "Privacy Policy", summary: "What LogBeam collects, about its customers and their visitors, and why.", changeFrequency: "yearly", priority: 0.3, lastModified: LEGAL_UPDATED },
  { path: "/terms", name: "Terms of Service", summary: "The terms for using LogBeam.", changeFrequency: "yearly", priority: 0.3, lastModified: LEGAL_UPDATED },
  { path: "/refunds", name: "Refund and cancellation policy", summary: "How the free trial, cancelling, plan changes and refunds work.", changeFrequency: "yearly", priority: 0.4, lastModified: LEGAL_UPDATED },
  { path: ABOUT_PAGE.path, name: ABOUT_PAGE.title, summary: ABOUT_PAGE.description, changeFrequency: "yearly", priority: 0.4 },
  { path: CONTACT_PAGE.path, name: "Contact", summary: CONTACT_PAGE.description, changeFrequency: "yearly", priority: 0.5 },
];

/** The install docs: the hub, then one guide per framework. */
export const DOC_PAGES: readonly PublicPage[] = [
  { path: DOCS_HUB.path, name: "Install docs", summary: DOCS_HUB.description, changeFrequency: "monthly", priority: 0.7 },
  ...GUIDES.map((g): PublicPage => ({ path: guidePath(g), name: guideTitle(g), summary: g.description, changeFrequency: "monthly", priority: 0.6 })),
  ...TOPICS.map((t): PublicPage => ({ path: topicPath(t), name: t.title, summary: t.description, changeFrequency: "monthly", priority: 0.6 })),
];

/** LogBeam from inside AI agents: the hub, then one page per agent. */
export const AGENT_PAGES: readonly PublicPage[] = [
  { path: AGENTS_HUB.path, name: AGENTS_HUB.title, summary: AGENTS_HUB.description, changeFrequency: "monthly", priority: 0.6, lastModified: AGENTS[0]!.checked },
  ...AGENTS.map((a): PublicPage => ({ path: agentPath(a), name: a.title, summary: a.description, changeFrequency: "monthly", priority: 0.6, lastModified: a.checked })),
];

/** "LogBeam vs X": the hub, then one page per product. */
export const COMPARE_PAGES: readonly PublicPage[] = [
  { path: COMPARE_HUB.path, name: "Compare LogBeam", summary: COMPARE_HUB.description, changeFrequency: "monthly", priority: 0.6 },
  ...COMPETITORS.map((c): PublicPage => ({ path: comparePath(c), name: compareTitle(c), summary: c.description, changeFrequency: "monthly", priority: 0.6, lastModified: c.checked })),
];

/** One page per headline feature, after the hub. */
export const FEATURE_PAGES: readonly PublicPage[] = [
  { path: FEATURES_HUB.path, name: FEATURES_HUB.title, summary: FEATURES_HUB.description, changeFrequency: "monthly", priority: 0.8 },
  ...FEATURES.map((f): PublicPage => ({ path: featurePath(f), name: f.metaTitle, summary: f.description, changeFrequency: "monthly", priority: 0.8 })),
];

/** The web analytics glossary: the hub, then one page per term. */
export const GLOSSARY_PAGES: readonly PublicPage[] = [
  { path: GLOSSARY_HUB.path, name: GLOSSARY_HUB.title, summary: GLOSSARY_HUB.description, changeFrequency: "monthly", priority: 0.6 },
  ...GLOSSARY_TERMS.map((t): PublicPage => ({ path: glossaryPath(t), name: t.question, summary: t.description, changeFrequency: "monthly", priority: 0.5 })),
];

/** Free tools: useful without an account, and the pages other sites link to. The hub, then each tool. */
export const TOOL_PAGES: readonly PublicPage[] = [
  { path: TOOLS_HUB.path, name: TOOLS_HUB.title, summary: TOOLS_HUB.description, changeFrequency: "monthly", priority: 0.6 },
  ...TOOLS.map((t): PublicPage => ({ path: t.path, name: t.title, summary: t.description, changeFrequency: "monthly", priority: 0.7 })),
];

/** All public pages, in sitemap order. */
export function publicPages(): readonly PublicPage[] {
  return [...CORE_PAGES, ...FEATURE_PAGES, ...DOC_PAGES, ...AGENT_PAGES, ...COMPARE_PAGES, ...TOOL_PAGES, ...GLOSSARY_PAGES];
}
