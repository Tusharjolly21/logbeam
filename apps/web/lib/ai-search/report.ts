import type { CrawlerPageRow, Purpose } from "../crawlers/types";
import type { AiReferralRow } from "../stats/types";
import { assistantForHost, ASSISTANTS } from "./assistants";

/**
 * The AI search report: what AI reads on a site (crawler requests from services/crawlerd) joined, page by page
 * and company by company, with the visitors AI assistants send back (AI referrals from the tracking script).
 *
 * The three steps of being found through AI, in the order they happen:
 * 1. crawled: training, indexing and general crawlers copy the page;
 * 2. read live: a "fetch" crawler (ChatGPT-User, Claude-User, Perplexity-User...) opens it while answering someone;
 * 3. visited: the person clicks the link in the answer and lands on the page.
 *
 * Pure: the loader (load.ts) reads the rows, the page only draws the result.
 */

export interface Period<T> {
  current: readonly T[];
  previous: readonly T[];
}

export interface AiSearchInput {
  crawls: Period<CrawlerPageRow>;
  referrals: Period<AiReferralRow>;
}

export interface PurposeCounts {
  /** Training, indexing and general crawling: copies kept for later. */
  crawled: number;
  /** Fetches while answering someone right now. */
  live: number;
}

export interface ProviderRow extends PurposeCounts {
  provider: string;
  /** The provider's assistants that sent visitors, for their logos and names. */
  assistants: string[];
  visits: number;
  previousVisits: number;
}

export type PageStatus = "cited" | "read" | "visited";

export interface PageRow extends PurposeCounts {
  path: string;
  visits: number;
  previousVisits: number;
  /** Companies whose crawlers read it, most requests first. */
  readers: string[];
  /** Assistant ids that sent visitors to it, most visits first. */
  senders: string[];
  /**
   * cited: AI sent visitors to it. read: AI reads it but sent nobody (yet). visited: AI sent visitors but no crawler
   * report covers it (crawler tracking is off, or the answer came from an index we do not see).
   */
  status: PageStatus;
}

export interface AiSearchTotals extends PurposeCounts {
  previousCrawled: number;
  previousLive: number;
  visits: number;
  previousVisits: number;
  /** Pages any AI crawler read. */
  pagesRead: number;
  /** Pages AI assistants sent visitors to. */
  pagesCited: number;
  /**
   * Visits per live read, over the companies that have live reads: how often an AI answer that read the site led
   * someone to it. Null without live reads.
   */
  clickThrough: number | null;
}

export interface AiSearchReport {
  totals: AiSearchTotals;
  /** Whether any crawler request was reported in either period: without it the read side is simply not set up. */
  crawlerTracking: boolean;
  providers: ProviderRow[];
  pages: PageRow[];
  /** Pages AI sends more visitors to than in the previous period, most gained first. */
  rising: PageRow[];
  /**
   * Pages assistants read live far more than they send visitors to, against the site's own rate: what answers use
   * but rarely link to. Biggest shortfall first.
   */
  unlinked: PageRow[];
}

export const LIST_LIMIT = 5;
/** A page needs this many live reads before its visits are compared with the site's rate. */
export const MIN_LIVE_READS = 5;
/** A page is "rarely linked" when it got less than this share of the visits the site's rate predicts. */
export const UNLINKED_SHARE = 0.5;

const isLive = (p: Purpose) => p === "fetch";
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Distinct keys of `weights`, heaviest first, then by name. */
function ranked(weights: Map<string, number>): string[] {
  return [...weights].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0])).map(([k]) => k);
}

function add(map: Map<string, number>, key: string, n: number) {
  map.set(key, (map.get(key) ?? 0) + n);
}

const providerOf = (host: string) => assistantForHost(host)?.provider ?? host;

export function buildAiSearchReport({ crawls, referrals }: AiSearchInput): AiSearchReport {
  const pages = new Map<string, { row: PageRow; readers: Map<string, number>; senders: Map<string, number> }>();
  const page = (path: string) => {
    let p = pages.get(path);
    if (!p) {
      p = { row: { path, crawled: 0, live: 0, visits: 0, previousVisits: 0, readers: [], senders: [], status: "read" }, readers: new Map(), senders: new Map() };
      pages.set(path, p);
    }
    return p;
  };
  const providers = new Map<string, { row: ProviderRow; assistants: Map<string, number> }>();
  const provider = (name: string) => {
    let p = providers.get(name);
    if (!p) {
      p = { row: { provider: name, crawled: 0, live: 0, visits: 0, previousVisits: 0, assistants: [] }, assistants: new Map() };
      providers.set(name, p);
    }
    return p;
  };

  const totals: AiSearchTotals = { crawled: 0, live: 0, previousCrawled: 0, previousLive: 0, visits: 0, previousVisits: 0, pagesRead: 0, pagesCited: 0, clickThrough: null };

  for (const c of crawls.current) {
    const key = isLive(c.purpose) ? "live" : "crawled";
    totals[key] += c.requests;
    const p = page(c.path);
    p.row[key] += c.requests;
    add(p.readers, c.provider, c.requests);
    provider(c.provider).row[key] += c.requests;
  }
  for (const c of crawls.previous) totals[isLive(c.purpose) ? "previousLive" : "previousCrawled"] += c.requests;

  for (const r of referrals.current) {
    const assistant = assistantForHost(r.host);
    totals.visits += r.visitors;
    const p = page(r.path);
    p.row.visits += r.visitors;
    add(p.senders, assistant?.id ?? r.host, r.visitors);
    const prov = provider(providerOf(r.host));
    prov.row.visits += r.visitors;
    add(prov.assistants, assistant?.id ?? r.host, r.visitors);
  }
  for (const r of referrals.previous) {
    totals.previousVisits += r.visitors;
    // Pages and companies that only had visits before still show, so a fall to zero is seen.
    page(r.path).row.previousVisits += r.visitors;
    provider(providerOf(r.host)).row.previousVisits += r.visitors;
  }

  const pageRows = [...pages.values()].map(({ row, readers, senders }): PageRow => {
    const read = row.crawled + row.live > 0;
    return { ...row, readers: ranked(readers), senders: ranked(senders), status: row.visits > 0 ? (read ? "cited" : "visited") : "read" };
  });
  totals.pagesRead = pageRows.filter((p) => p.crawled + p.live > 0).length;
  totals.pagesCited = pageRows.filter((p) => p.visits > 0).length;
  // Only visits from companies whose live reads are counted: an assistant whose fetches nobody reports (no crawler
  // tracking for it) would otherwise inflate the rate past what reads can explain.
  const linkedVisits = [...providers.values()].filter((p) => p.row.live > 0).reduce((n, p) => n + p.row.visits, 0);
  totals.clickThrough = totals.live > 0 ? linkedVisits / totals.live : null;

  const byWeight = (a: PageRow, b: PageRow) => b.visits - a.visits || b.live - a.live || b.crawled - a.crawled || cmp(a.path, b.path);
  const shownPages = pageRows.filter((p) => p.visits + p.crawled + p.live > 0).sort(byWeight);

  // Assistants' own order (ChatGPT first) breaks ties between companies with the same numbers.
  const order = new Map(ASSISTANTS.map((a, i) => [a.provider, i]));
  const providerRows = [...providers.values()]
    .map(({ row, assistants }) => ({ ...row, assistants: ranked(assistants) }))
    .filter((p) => p.visits + p.previousVisits + p.crawled + p.live > 0)
    .sort((a, b) => b.visits - a.visits || b.live + b.crawled - (a.live + a.crawled) || (order.get(a.provider) ?? 99) - (order.get(b.provider) ?? 99) || cmp(a.provider, b.provider));

  return {
    totals,
    crawlerTracking: crawls.current.length + crawls.previous.length > 0,
    providers: providerRows,
    pages: shownPages,
    rising: pageRows
      .filter((p) => p.visits > p.previousVisits)
      .sort((a, b) => b.visits - b.previousVisits - (a.visits - a.previousVisits) || cmp(a.path, b.path))
      .slice(0, LIST_LIMIT),
    unlinked: unlinked(pageRows, totals.clickThrough),
  };
}

/** Pages whose visits fall short of `live reads × the site's visits per live read`, biggest shortfall first. */
function unlinked(rows: readonly PageRow[], rate: number | null): PageRow[] {
  const expected = (p: PageRow) => p.live * (rate ?? 0);
  return rows
    .filter((p) => p.live >= MIN_LIVE_READS && (p.visits === 0 || p.visits < expected(p) * UNLINKED_SHARE))
    .sort((a, b) => expected(b) - b.visits - (expected(a) - a.visits) || b.live - a.live || cmp(a.path, b.path))
    .slice(0, LIST_LIMIT);
}
