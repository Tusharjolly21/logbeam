import type { CrawlerSetup } from "../crawlers/setup-state";

/**
 * The pill on Settings > AI crawlers that answers "is it working?": when the last report came in, or that a key exists
 * and no report has yet. Nothing while it is off: the page's setup rows already say what to do.
 */
export function crawlerStatus(setup: CrawlerSetup): { tone: "good" | "waiting"; label: string } | null {
  switch (setup.kind) {
    case "receiving":
      return { tone: "good", label: `Last report ${setup.lastDay}` };
    case "waiting":
      return { tone: "waiting", label: "Key made, no report yet" };
    case "off":
      return null;
  }
}
