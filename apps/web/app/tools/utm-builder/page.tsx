import { DocsShell } from "@/components/docs/docs-page";
import { Icon } from "@/components/landing/icon";
import { UtmBuilder } from "@/components/tools/utm-builder";
import { jsonLdScript } from "@/lib/marketing/seo";
import { UTM_CRUMBS, UTM_PAGE, UTM_SECTIONS, utmJsonLd, utmMetadata } from "@/lib/tools/utm-guide";

export const metadata = utmMetadata();

/** /tools/utm-builder: a free link builder, then a short guide to UTM tags and how LogBeam reports them. */
export default function UtmBuilderPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(utmJsonLd(process.env)) }} />
      <DocsShell
        crumbs={UTM_CRUMBS}
        icon={<Icon name="link" width={22} height={22} aria-hidden />}
        title={UTM_PAGE.title}
        lead={UTM_PAGE.lead}
        sections={UTM_SECTIONS}
        intro={<UtmBuilder />}
        cta={{ title: "See which campaigns pay off", body: "LogBeam shows every UTM source, medium and campaign, and the revenue each one brought in. No cookies." }}
      />
    </>
  );
}
