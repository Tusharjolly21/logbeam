import type { ReactNode } from "react";
import { DocsShell } from "@/components/docs/docs-page";
import { Icon } from "@/components/landing/icon";
import type { DocSection } from "@/lib/docs/guides";
import { jsonLdScript } from "@/lib/marketing/seo";
import { moreToolsSection } from "@/lib/tools/catalog";
import { toolCrumbs, type ToolPageInfo } from "@/lib/tools/tool-page";

/**
 * A free tool's page: its structured data, the tool itself under the title, the guide below it, and links to the
 * other tools at the end.
 */
export function ToolPage({
  info,
  jsonLd,
  sections,
  cta,
  children,
}: {
  info: ToolPageInfo;
  jsonLd: Record<string, unknown>;
  sections: readonly DocSection[];
  cta: { title: string; body: string };
  /** The tool. */
  children: ReactNode;
}) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      <DocsShell
        crumbs={toolCrumbs(info)}
        icon={<Icon name={info.icon} width={22} height={22} aria-hidden />}
        title={info.title}
        lead={info.lead}
        sections={[...sections, moreToolsSection(info.path)]}
        intro={children}
        cta={cta}
      />
    </>
  );
}
