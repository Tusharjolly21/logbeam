import type { DocSection } from "@/lib/docs/guides";
import { AB_TEST_PAGE } from "./ab-test-guide";
import { AI_CRAWLER_PAGE } from "./ai-crawler-guide";
import { CONVERSION_RATE_PAGE } from "./conversion-rate-guide";
import { SAMPLE_SIZE_PAGE } from "./sample-size-guide";
import type { ToolPageInfo } from "./tool-page";
import { UTM_PAGE } from "./utm-guide";

/** Every free tool, in the order the hub and footer list them. The sitemap's TOOL_PAGES is built from it. */
export const TOOLS: readonly ToolPageInfo[] = [UTM_PAGE, AB_TEST_PAGE, SAMPLE_SIZE_PAGE, CONVERSION_RATE_PAGE, AI_CRAWLER_PAGE];

/** A closing section on each tool page that links to the others, so each one leads to the rest. */
export function moreToolsSection(currentPath: string): DocSection {
  return {
    id: "more-tools",
    icon: "layers",
    title: "More free tools",
    blocks: [
      {
        kind: "list",
        items: TOOLS.filter((t) => t.path !== currentPath).map((t) => `[${t.label}](${t.path}): ${t.blurb}`),
      },
    ],
  };
}
