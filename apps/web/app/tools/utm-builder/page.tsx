import { ToolPage } from "@/components/tools/tool-page";
import { UtmBuilder } from "@/components/tools/utm-builder";
import { UTM_PAGE, UTM_SECTIONS, utmJsonLd, utmMetadata } from "@/lib/tools/utm-guide";

export const metadata = utmMetadata();

/** /tools/utm-builder: a free link builder, then a short guide to UTM tags and how LogBeam reports them. */
export default function UtmBuilderPage() {
  return (
    <ToolPage
      info={UTM_PAGE}
      jsonLd={utmJsonLd(process.env)}
      sections={UTM_SECTIONS}
      cta={{ title: "See which campaigns pay off", body: "LogBeam shows every UTM source, medium and campaign, and the revenue each one brought in. No cookies." }}
    >
      <UtmBuilder />
    </ToolPage>
  );
}
