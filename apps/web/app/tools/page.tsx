import { DocsShell } from "@/components/docs/docs-page";
import { Icon } from "@/components/landing/icon";
import { ToolsIndex } from "@/components/tools/tools-index";
import { docsJsonLd } from "@/lib/docs/seo";
import { jsonLdScript } from "@/lib/marketing/seo";
import { TOOLS_HUB, toolsHubMetadata } from "@/lib/tools/tool-page";

export const metadata = toolsHubMetadata();

const CRUMBS = [
  { href: "/", label: "LogBeam" },
  { href: TOOLS_HUB.path, label: "Free tools" },
] as const;

/** /tools: every free tool, one card each. */
export default function ToolsHub() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, CRUMBS)) }} />
      <DocsShell
        crumbs={CRUMBS}
        icon={<Icon name="settings" width={22} height={22} aria-hidden />}
        title={TOOLS_HUB.title}
        lead={TOOLS_HUB.lead}
        sections={[]}
        intro={<ToolsIndex />}
        cta={{ title: "Get these numbers without the maths", body: "LogBeam counts visitors, campaigns, goals and revenue for you, without cookies. Install it in one line." }}
      />
    </>
  );
}
