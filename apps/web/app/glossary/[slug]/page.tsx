import { notFound } from "next/navigation";
import { DocsShell } from "@/components/docs/docs-page";
import { DefinitionCard, RelatedTerms } from "@/components/glossary/glossary-views";
import { Icon } from "@/components/landing/icon";
import { glossaryCrumbs, glossaryJsonLd, glossaryTermMetadata } from "@/lib/glossary/seo";
import { GLOSSARY_TERMS, glossaryTerm } from "@/lib/glossary/terms";
import { jsonLdScript } from "@/lib/marketing/seo";
import { LAUNCH } from "@/lib/marketing/launch";

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return GLOSSARY_TERMS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Params }) {
  const t = glossaryTerm((await params).slug);
  return t ? glossaryTermMetadata(t) : {};
}

/** /glossary/<term>: the definition and formula, then how it works and exactly how LogBeam counts it. */
export default async function GlossaryTermPage({ params }: { params: Params }) {
  const t = glossaryTerm((await params).slug);
  if (!t) notFound();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(glossaryJsonLd(process.env, t)) }} />
      <DocsShell
        crumbs={glossaryCrumbs(t)}
        icon={<Icon name={t.icon} width={22} height={22} aria-hidden />}
        title={t.question}
        lead={`${t.term}, explained: what it means, how it is worked out, and how LogBeam counts it.`}
        sections={t.sections}
        intro={<DefinitionCard term={t} />}
        aside={<RelatedTerms term={t} />}
        cta={{ title: "See it for your own site", body: `One script tag, no cookies. ${LAUNCH.tryLine}` }}
      />
    </>
  );
}
