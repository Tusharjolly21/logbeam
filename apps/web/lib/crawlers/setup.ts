import "server-only";
import type { Site } from "@logbeam/sites";
import { crawlerKeys } from "../crawler-keys";
import { getCrawlerStats } from "./index";
import { crawlerSetup, type CrawlerSetup } from "./setup-state";

/** Reads the site's crawler key and newest crawler report. Never throws: a failed read counts as none. */
export async function readCrawlerSetup(site: Pick<Site, "id" | "workspaceId" | "timezone">, now: Date = new Date()): Promise<CrawlerSetup> {
  const [last, key] = await Promise.all([
    getCrawlerStats()
      .lastRequestAt(site.id)
      .catch((e) => {
        console.error("crawler presence read failed", e);
        return undefined;
      }),
    crawlerKeys()
      .status(site.workspaceId, site.id)
      .then((r) => (r.ok ? (r.value?.createdAt ?? null) : null))
      .catch((e) => {
        console.error("crawler key read failed", e);
        return undefined;
      }),
  ]);
  return crawlerSetup(last, key, site.timezone, now);
}
