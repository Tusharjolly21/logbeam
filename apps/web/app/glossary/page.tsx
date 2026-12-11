import { DocsShell } from "@/components/docs/docs-page";
import { GlossaryIndex } from "@/components/glossary/glossary-views";
import { Icon } from "@/components/landing/icon";
import { glossaryCrumbs, glossaryHubMetadata, glossaryJsonLd } from "@/lib/glossary/seo";
import { GLOSSARY_HUB } from "@/lib/glossary/terms";
import { jsonLdScript } from "@/lib/marketing/seo";
import { LAUNCH } from "@/lib/marketing/launch";

export const metadata = glossaryHubMetadata();

/** /glossary: every term, grouped, each linking to its own page. */
export default function GlossaryPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(glossaryJsonLd(process.env)) }} />
      <DocsShell
        crumbs={glossaryCrumbs()}
        icon={<Icon name="note" width={22} height={22} aria-hidden />}
        title={GLOSSARY_HUB.title}
        lead={GLOSSARY_HUB.lead}
        sections={[]}
        intro={<GlossaryIndex />}
        cta={{ title: "See these numbers for your own site", body: `One script tag, no cookies. ${LAUNCH.tryLine}` }}
      />
    </>
  );
}
