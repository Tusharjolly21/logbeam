import type { CrawlerStats } from "../crawlers/types";
import type { DateRange } from "../range";
import type { AiReferralStats } from "../stats/types";
import { buildAiSearchReport, type AiSearchReport } from "./report";

/** Rows read per side and period. A site with more distinct AI pages than this sees its busiest ones. */
export const CRAWL_ROWS = 2_000;
export const REFERRAL_ROWS = 1_000;

/**
 * Reads both sides for both periods in parallel and joins them. Crawler data is optional: when its store fails
 * (not configured, table missing) the report still shows the visits AI sends, as a site without crawler tracking.
 */
export async function loadAiSearch(
  stats: AiReferralStats,
  crawlers: Pick<CrawlerStats, "pages"> | null,
  siteId: string,
  range: DateRange,
  previous: DateRange,
  onCrawlerError: (e: unknown) => void = () => {},
): Promise<AiSearchReport> {
  const crawl = (r: DateRange) =>
    crawlers
      ? crawlers.pages(siteId, r, CRAWL_ROWS).catch((e) => {
          onCrawlerError(e);
          return [];
        })
      : Promise.resolve([]);
  const [current, before, visits, previousVisits] = await Promise.all([
    crawl(range),
    crawl(previous),
    stats.aiReferrals(siteId, range, REFERRAL_ROWS),
    stats.aiReferrals(siteId, previous, REFERRAL_ROWS),
  ]);
  return buildAiSearchReport({ crawls: { current, previous: before }, referrals: { current: visits, previous: previousVisits } });
}
