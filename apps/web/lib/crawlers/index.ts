import { withPublicDemo } from "../demo/public-demo";
import { ClickHouseCrawlerStats } from "./clickhouse";
import { demoCrawlerEvents } from "./demo";
import { MemoryCrawlerStats } from "./memory";
import type { CrawlerStats } from "./types";

export * from "./types";

let source: CrawlerStats | null = null;

/** ClickHouse when CLICKHOUSE_URL is set, generated sample data when LOGBEAM_DEMO_DATA=1 (same rule as the other reports). */
export function getCrawlerStats(env: NodeJS.ProcessEnv = process.env): CrawlerStats {
  if (source) return source;
  if (env.CLICKHOUSE_URL) source = withPublicDemo<CrawlerStats>(ClickHouseCrawlerStats.fromEnv(env), () => new MemoryCrawlerStats(demoCrawlerEvents("demo")), env);
  else if (env.LOGBEAM_DEMO_DATA === "1") {
    const memory = new MemoryCrawlerStats(demoCrawlerEvents("demo"));
    // Demo mode: every site shows the same generated data, whatever its id.
    source = {
      report: (_siteId, ...rest) => memory.report("demo", ...rest),
      pages: (_siteId, ...rest) => memory.pages("demo", ...rest),
      lastRequestAt: () => memory.lastRequestAt("demo"),
    };
  } else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return source;
}
