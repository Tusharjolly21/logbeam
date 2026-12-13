import type { Metadata } from "next";
import type { DocSection } from "@/lib/docs/guides";
import { docsJsonLd } from "@/lib/docs/seo";
import type { IconName } from "@/lib/marketing/content";
import { siteUrl } from "@/lib/site-metadata";

type Env = Record<string, string | undefined>;

/** A question shown on a tool page and repeated, word for word, in its FAQPage data. */
export interface ToolFaq {
  q: string;
  a: string;
}

/** What every free tool page says about itself: its address, words for search and the page, and its icon. */
export interface ToolPageInfo {
  path: string;
  /** The page heading. */
  title: string;
  /** Short name for breadcrumbs, the hub and footer links. */
  label: string;
  /** The search title: what people type, then the brand. */
  metaTitle: string;
  description: string;
  lead: string;
  /** One sentence for link lists and the hub's cards. */
  blurb: string;
  icon: IconName;
  /** The WebApplication name in structured data. */
  appName: string;
  /** The share image's words. */
  image: { title: string; subtitle: string };
}

export const TOOLS_HUB = {
  path: "/tools",
  title: "Free analytics tools",
  metaTitle: "Free analytics and marketing tools: UTM builder, A/B test calculators · LogBeam",
  description: "Free tools for marketers and founders: UTM links, conversion rate, A/B test significance, sample size and an AI crawler checker. No sign-up, in your browser.",
  lead: "Small tools for everyday questions: is this test a real win, how many visitors does it need, what is our conversion rate, which AI crawlers may read our site. Free, no sign-up, and everything runs in your browser.",
} as const;

export function toolCrumbs(page: Pick<ToolPageInfo, "path" | "label">): readonly { href: string; label: string }[] {
  return [
    { href: "/", label: "LogBeam" },
    { href: TOOLS_HUB.path, label: "Free tools" },
    { href: page.path, label: page.label },
  ];
}

export function toolMetadata(page: Pick<ToolPageInfo, "path" | "metaTitle" | "description">): Metadata {
  return {
    title: { absolute: page.metaTitle },
    description: page.description,
    alternates: { canonical: page.path },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "LogBeam", title: page.metaTitle, description: page.description, url: page.path },
  };
}

/** The questions as a page section, so what the FAQPage data says is exactly what people can read. */
export function questionsSection(faq: readonly ToolFaq[]): DocSection {
  return { id: "questions", icon: "help", title: "Questions", blocks: faq.map((f) => ({ kind: "p", text: `**${f.q}** ${f.a}` })) };
}

/** Breadcrumbs, the tool as a free WebApplication, and its questions as an FAQPage. */
export function toolJsonLd(page: ToolPageInfo, faq: readonly ToolFaq[], env: Env): Record<string, unknown> {
  const base = siteUrl(env).origin;
  const doc = docsJsonLd(env, toolCrumbs(page)) as { "@context": string; "@graph": Record<string, unknown>[] };
  return {
    ...doc,
    "@graph": [
      ...doc["@graph"],
      {
        "@type": "WebApplication",
        name: page.appName,
        url: `${base}${page.path}`,
        description: page.description,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@id": `${base}/#organization` },
      },
      {
        "@type": "FAQPage",
        mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

export function toolsHubMetadata(): Metadata {
  return toolMetadata(TOOLS_HUB);
}
