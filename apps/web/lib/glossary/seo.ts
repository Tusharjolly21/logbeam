import type { Metadata } from "next";
import { docsJsonLd } from "../docs/seo";
import { parseInline } from "../inline-text";
import { siteUrl } from "../site-metadata";
import { GLOSSARY_HUB, GLOSSARY_TERMS, glossaryPath, type GlossaryTerm } from "./terms";

type Env = Record<string, string | undefined>;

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

export const glossaryHubMetadata = (): Metadata => pageMetadata(GLOSSARY_HUB.path, GLOSSARY_HUB.title, GLOSSARY_HUB.description);
export const glossaryTermMetadata = (t: GlossaryTerm): Metadata => pageMetadata(glossaryPath(t), t.question, t.description);

export const glossaryCrumbs = (t?: GlossaryTerm) => [
  { href: "/", label: "LogBeam" },
  { href: GLOSSARY_HUB.path, label: "Glossary" },
  ...(t ? [{ href: glossaryPath(t), label: t.term }] : []),
];

/** Text without its **bold**, `code` and [link](...) marks, for structured data. */
export const plainText = (text: string): string => parseInline(text).map((r) => r.text).join("");

const setId = (base: string) => `${base}${GLOSSARY_HUB.path}#terms`;

/** Breadcrumbs plus the glossary as a DefinedTermSet (on the hub) or one DefinedTerm in it (on a term's page). */
export function glossaryJsonLd(env: Env, t?: GlossaryTerm): Record<string, unknown> {
  const base = siteUrl(env).origin;
  const doc = docsJsonLd(env, glossaryCrumbs(t));
  const graph = doc["@graph"] as Record<string, unknown>[];
  const term = (x: GlossaryTerm) => ({
    "@type": "DefinedTerm",
    "@id": `${base}${glossaryPath(x)}#term`,
    name: x.term,
    description: plainText(x.definition),
    url: `${base}${glossaryPath(x)}`,
    inDefinedTermSet: { "@id": setId(base) },
  });
  if (t) graph.push(term(t));
  else
    graph.push({
      "@type": "DefinedTermSet",
      "@id": setId(base),
      name: GLOSSARY_HUB.title,
      description: GLOSSARY_HUB.description,
      url: `${base}${GLOSSARY_HUB.path}`,
      hasDefinedTerm: GLOSSARY_TERMS.map(term),
    });
  return doc;
}
