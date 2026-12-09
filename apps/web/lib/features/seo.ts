import type { Metadata } from "next";
import { docsJsonLd } from "../docs/seo";
import { siteUrl } from "../site-metadata";
import { FEATURES_HUB, featurePath, type FeaturePage } from "./pages";

type Env = Record<string, string | undefined>;

function pageMetadata(path: string, title: string, description: string): Metadata {
  const full = `${title} · LogBeam`;
  return {
    title: { absolute: full },
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "LogBeam", title: full, description, url: path },
  };
}

export const featuresHubMetadata = (): Metadata => pageMetadata(FEATURES_HUB.path, FEATURES_HUB.metaTitle, FEATURES_HUB.description);
export const featureMetadata = (f: FeaturePage): Metadata => pageMetadata(featurePath(f), f.metaTitle, f.description);

export const featureCrumbs = (f?: FeaturePage) => [
  { href: "/", label: "LogBeam" },
  { href: FEATURES_HUB.path, label: "Features" },
  ...(f ? [{ href: featurePath(f), label: f.name }] : []),
];

/** Breadcrumbs, the page itself, and its questions as an FAQPage, so they can show in search results. */
export function featureJsonLd(env: Env, f: FeaturePage): Record<string, unknown> {
  const base = siteUrl(env).origin;
  const url = `${base}${featurePath(f)}`;
  const doc = docsJsonLd(env, featureCrumbs(f));
  const graph = doc["@graph"] as Record<string, unknown>[];
  graph.push(
    {
      "@type": "WebPage",
      "@id": url,
      url,
      name: f.metaTitle,
      description: f.description,
      inLanguage: "en",
      isPartOf: { "@id": `${base}/#website` },
      about: { "@id": `${base}/#software` },
    },
    {
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      mainEntity: f.faq.map((q) => ({ "@type": "Question", name: q.q, acceptedAnswer: { "@type": "Answer", text: q.a } })),
    },
  );
  return doc;
}
