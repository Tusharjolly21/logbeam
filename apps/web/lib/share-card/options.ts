import { PANELS, type Panel } from "../dashboard/panels";
import type { Dimension } from "../stats/dimensions";

/** The cards drawn from the visits of a period: the overview chart and each breakdown panel of the dashboard. */
export const STATS_CARDS = ["overview", "pages", "sources", "devices", "countries"] as const;
export type StatsCardId = (typeof STATS_CARDS)[number];

/**
 * Everything that can be shared as an image: the dashboard's cards, then whole report pages (who is on the site right
 * now, what it earned). Each is the card's own id, so the share button and the image route agree on what it means.
 */
export const SHARE_CARDS = [...STATS_CARDS, "realtime", "revenue", "goals", "funnels", "returning"] as const;
export type ShareCardId = (typeof SHARE_CARDS)[number];

export const isStatsCard = (card: ShareCardId): card is StatsCardId => (STATS_CARDS as readonly string[]).includes(card);

/**
 * The image sizes on offer. Wide is the link-preview shape X and LinkedIn show in full; tall is 4:5, the tallest
 * picture Instagram and LinkedIn keep uncropped in the feed.
 */
export const SHARE_SIZES = {
  wide: { width: 1200, height: 630 },
  tall: { width: 1080, height: 1350 },
} as const;
export type ShareSize = keyof typeof SHARE_SIZES;

export interface ShareOptions {
  card: ShareCardId;
  /** The tab of a breakdown card ("country", "city"...); null for every other card. */
  dimension: Dimension | null;
  size: ShareSize;
  /** Leave out visitor counts and show shares only, for people who would rather not say how big they are. */
  hideNumbers: boolean;
  /** Which one a report page shows: the funnel's id, or the weeks of the returning grid. Null for every other card. */
  subject: string | null;
}

/** The options of a dashboard card, drawn from the visits of a period. */
export type StatsShareOptions = ShareOptions & { card: StatsCardId };

/** Response header of the image carrying its headline, URI-encoded (headers are ASCII), for the text of a post. */
export const HEADLINE_HEADER = "x-share-headline";

/** The query parameters of the image URL besides the date range. */
export const PARAM = { card: "card", tab: "tab", size: "size", hide: "hide", subject: "of" } as const;

/** The cards that show one of several things, named by `subject`. Each card's reader checks the value itself. */
const SUBJECT_CARDS: readonly ShareCardId[] = ["funnels", "returning"];
const SUBJECT = /^[A-Za-z0-9_-]{1,64}$/;

const isCard = (v: string | undefined): v is ShareCardId => (SHARE_CARDS as readonly string[]).includes(v ?? "");

/** The breakdown panel a card id names, or null for the overview chart. */
export function panelOf(card: ShareCardId): Panel | null {
  return PANELS.find((p) => p.id === card) ?? null;
}

/**
 * Reads the share options from the image URL, or null when they do not name a card. A breakdown card's tab must be
 * one of its own tabs (anything else falls back to its first); size and hide default to wide and off. A subject is
 * kept only for a card that shows one of several things, and only when it looks like an id.
 */
export function parseShareOptions(query: Readonly<Record<string, string | undefined>>): ShareOptions | null {
  const card = query[PARAM.card];
  if (!isCard(card)) return null;
  const panel = panelOf(card);
  const dimension = panel ? (panel.tabs.find((t) => t.dimension === query[PARAM.tab]) ?? panel.tabs[0]).dimension : null;
  const size: ShareSize = query[PARAM.size] === "tall" ? "tall" : "wide";
  const raw = query[PARAM.subject];
  const subject = SUBJECT_CARDS.includes(card) && raw && SUBJECT.test(raw) ? raw : null;
  return { card, dimension, size, hideNumbers: query[PARAM.hide] === "1", subject };
}

/** Range parameters the image keeps from the page: the same period the card shows. Filters are left out on purpose. */
const RANGE_KEYS = ["range", "from", "to"] as const;

/** The image URL for a card, its options and the page's range. */
export function shareImageHref(siteId: string, options: ShareOptions, page: Readonly<Record<string, string | undefined>>): string {
  const q = new URLSearchParams();
  q.set(PARAM.card, options.card);
  if (options.dimension) q.set(PARAM.tab, options.dimension);
  if (options.size !== "wide") q.set(PARAM.size, options.size);
  if (options.hideNumbers) q.set(PARAM.hide, "1");
  if (options.subject) q.set(PARAM.subject, options.subject);
  for (const k of RANGE_KEYS) {
    const v = page[k];
    if (v) q.set(k, v);
  }
  return `/api/sites/${encodeURIComponent(siteId)}/share-image?${q.toString()}`;
}

/** "nexus-ui-com-locations-last-30-days.png": what the downloaded file is called. */
export function shareFileName(domain: string, title: string, range: string): string {
  const slug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return `${[slug(domain), slug(title), slug(range)].filter(Boolean).join("-")}.png`;
}
