import { AiCrawlerChecker } from "@/components/tools/ai-crawler-checker";
import { ToolPage } from "@/components/tools/tool-page";
import { AI_CRAWLER_PAGE, AI_CRAWLER_SECTIONS, aiCrawlerJsonLd, aiCrawlerMetadata } from "@/lib/tools/ai-crawler-guide";

export const metadata = aiCrawlerMetadata();

/** /tools/ai-crawler-checker: paste a robots.txt, see each AI crawler's access, then how to block training only. */
export default function AiCrawlerCheckerPage() {
  return (
    <ToolPage
      info={AI_CRAWLER_PAGE}
      jsonLd={aiCrawlerJsonLd(process.env)}
      sections={AI_CRAWLER_SECTIONS}
      cta={{ title: "See which AI crawlers really come", body: "LogBeam shows which AI crawlers read your pages, and the visitors ChatGPT, Claude and Perplexity send back. No cookies." }}
    >
      <AiCrawlerChecker />
    </ToolPage>
  );
}
