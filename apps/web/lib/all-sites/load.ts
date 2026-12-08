import { previousRange, resolveRange, type DateRange } from "../range";
import type { StatsSource, Summary } from "../stats/types";

/** The site fields the All websites page shows. */
export interface SiteRef {
  id: string;
  name: string;
  domain: string;
  /** IANA zone the site counts its days in. */
  timezone: string;
}

/** One site's numbers for the chosen period. */
export type SiteCard =
  | {
      site: SiteRef;
      ok: true;
      summary: Summary;
      previous: Summary;
      /** Visitors per bucket of the period, oldest first, for the sparkline. */
      trend: number[];
    }
  | { site: SiteRef; ok: false };

/** The range params of the page: `range`, `from`, `to` (see resolveRange). */
export type RangeQuery = { range?: string; from?: string; to?: string };

/** At most this many sites are queried at once, so a large workspace does not flood the analytics store. */
export const SITE_CONCURRENCY = 4;

/**
 * Loads every site's totals, the previous period's totals and the visitor trend. Each site's range
 * is resolved in its own time zone, the same days its own dashboard shows for the same picker choice.
 * One site failing does not hide the others: its card comes back with `ok: false`.
 */
export async function loadSiteCards(
  stats: Pick<StatsSource, "summary" | "series">,
  sites: readonly SiteRef[],
  query: RangeQuery,
  now: Date = new Date(),
  onError: (siteId: string, error: unknown) => void = () => {},
): Promise<SiteCard[]> {
  return mapLimit(sites, SITE_CONCURRENCY, async (site): Promise<SiteCard> => {
    const range: DateRange = resolveRange(query, now, site.timezone);
    try {
      const [summary, previous, series] = await Promise.all([
        stats.summary(site.id, range),
        stats.summary(site.id, previousRange(range, now)),
        stats.series(site.id, range, now),
      ]);
      return { site, ok: true, summary, previous, trend: series.map((p) => p.visitors) };
    } catch (e) {
      onError(site.id, e);
      return { site, ok: false };
    }
  });
}

/** Like Promise.all over `items.map(fn)`, with at most `limit` calls running at a time. Keeps input order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError("limit must be a positive integer");
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
