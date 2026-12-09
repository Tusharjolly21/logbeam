import type { Metadata } from "next";
import type { DocSection } from "@/lib/docs/guides";
import { docsJsonLd } from "@/lib/docs/seo";
import { siteUrl } from "@/lib/site-metadata";
import { UTM_FIELD_INFO, UTM_FIELDS } from "./utm";

type Env = Record<string, string | undefined>;

export const UTM_PAGE = {
  path: "/tools/utm-builder",
  title: "Free UTM builder",
  /** The search title: what people type, then the brand. */
  metaTitle: "Free UTM Builder: create campaign links with UTM tags · LogBeam",
  description: "Build links with UTM tags for Google Ads, Facebook, LinkedIn and newsletters. Free, no sign-up, runs in your browser. Copy the link and track every campaign.",
  lead: "Add UTM tags to any link in a few seconds. Pick where you'll post it, name the campaign and copy the link. It runs in your browser: nothing you type is sent anywhere.",
} as const;

export const UTM_CRUMBS = [
  { href: "/", label: "LogBeam" },
  { href: UTM_PAGE.path, label: "UTM builder" },
] as const;

export const UTM_FAQ: readonly { q: string; a: string }[] = [
  {
    q: "Which UTM tags do I need?",
    a: "Source, medium and campaign. Every campaign report groups by those three. Term and content are optional: term is for paid search keywords, content tells two links in the same campaign apart.",
  },
  {
    q: "Are UTM tags case sensitive?",
    a: "Yes. Most analytics tools count \"Facebook\" and \"facebook\" as two sources. This builder lower-cases every value and turns spaces into hyphens, so the same campaign always lands in one row.",
  },
  {
    q: "Do UTM tags hurt SEO?",
    a: "No. Search engines don't rank a page higher or lower for its UTM tags. Keep them off links between your own pages, though, because a tagged internal link makes a normal visit look like a campaign.",
  },
  {
    q: "Can I use UTM links in emails and QR codes?",
    a: "Yes. A UTM link is an ordinary web address, so it works anywhere a link does: emails, QR codes, PDFs, bios and ads.",
  },
  {
    q: "Does this tool save my links?",
    a: "No. The link is built in your browser and nothing you type leaves the page.",
  },
];

const fieldRows = UTM_FIELDS.map((f) => [f, UTM_FIELD_INFO[f].hint, UTM_FIELD_INFO[f].example]);

export const UTM_SECTIONS: readonly DocSection[] = [
  {
    id: "what-are-utm-tags",
    icon: "tag",
    title: "What UTM tags are",
    blocks: [
      {
        kind: "p",
        text: "UTM tags are short labels added to the end of a link, after a `?`. When someone clicks the link, your analytics reads the labels and files the visit under that source, medium and campaign, instead of a vague \"direct\" or \"social\".",
      },
      { kind: "table", head: ["Tag", "What it says", "Example"], rows: fieldRows },
      { kind: "code", label: "A tagged link", code: "https://example.com/pricing?utm_source=newsletter&utm_medium=email&utm_campaign=spring-launch" },
    ],
  },
  {
    id: "naming",
    icon: "check",
    title: "Name them so reports stay clean",
    blocks: [
      {
        kind: "list",
        items: [
          "**Always lower case.** \"Facebook\" and \"facebook\" become two rows in most reports.",
          "**Hyphens, not spaces.** A space turns into `%20` and is easy to mistype later.",
          "**One name per place.** Pick `x` or `twitter` and use it every time.",
          "**Medium is the kind of link**, such as `cpc`, `social`, `email` or `referral`. The place goes in source.",
          "**Never tag links between your own pages.** It makes an ordinary visit look like it came from a campaign.",
        ],
      },
    ],
  },
  {
    id: "see-results",
    icon: "chart",
    title: "See every campaign in LogBeam",
    blocks: [
      {
        kind: "p",
        text: "LogBeam keeps the UTM tags of every visit, without cookies. The Sources panel on your dashboard has **UTM source**, **Medium** and **Campaign** tabs, and you can filter the whole dashboard to one campaign. Connect Stripe, Dodo Payments or Polar and you also see the [revenue each campaign brought in](/features/revenue-attribution).",
      },
      { kind: "p", text: "[Install LogBeam](/docs) in one line, or [compare it with Google Analytics](/compare/google-analytics)." },
    ],
  },
  {
    id: "questions",
    icon: "help",
    title: "Questions",
    blocks: UTM_FAQ.map((f) => ({ kind: "p", text: `**${f.q}** ${f.a}` })),
  },
];

export function utmMetadata(): Metadata {
  return {
    title: { absolute: UTM_PAGE.metaTitle },
    description: UTM_PAGE.description,
    alternates: { canonical: UTM_PAGE.path },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "LogBeam", title: UTM_PAGE.metaTitle, description: UTM_PAGE.description, url: UTM_PAGE.path },
  };
}

/** Breadcrumbs, the tool as a free WebApplication, and its questions as an FAQPage. */
export function utmJsonLd(env: Env): Record<string, unknown> {
  const base = siteUrl(env).origin;
  const doc = docsJsonLd(env, UTM_CRUMBS) as { "@context": string; "@graph": Record<string, unknown>[] };
  return {
    ...doc,
    "@graph": [
      ...doc["@graph"],
      {
        "@type": "WebApplication",
        name: "LogBeam UTM builder",
        url: `${base}${UTM_PAGE.path}`,
        description: UTM_PAGE.description,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@id": `${base}/#organization` },
      },
      {
        "@type": "FAQPage",
        mainEntity: UTM_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}
