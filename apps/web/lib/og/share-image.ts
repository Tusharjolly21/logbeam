import type { ShareLinkService } from "@logbeam/sites";
import { resolveRange } from "../range";
import { loadOverview, type Dimension } from "../stats";
import type { EngagementStats, StatsSource } from "../stats/types";
import { shareWorld, type WorldShotData } from "./world-data";

/** The window a share link's preview covers, whatever range a visitor later picks on the page. */
export const SHARE_IMAGE_RANGE = { value: "30d", label: "Last 30 days" } as const;
const COUNTRIES = 12;

/**
 * What a share link's preview image shows, or null for the plain card: a token that opens nothing, or a link behind a
 * password (its preview names nothing, like its page title). Only the data of the cards the owner shows is read.
 */
export async function shareImageData(
  links: Pick<ShareLinkService, "open">,
  stats: StatsSource & EngagementStats,
  token: string,
  now: Date = new Date(),
): Promise<WorldShotData | null> {
  const opened = await links.open(token);
  if (!opened || opened.link.passwordHash) return null;
  const { site, link } = opened;
  const cards = new Set(link.cards);
  if (!cards.has("chart") && !cards.has("sources") && !cards.has("countries")) return shareWorld({ site, cards: link.cards, overview: null, rangeLabel: SHARE_IMAGE_RANGE.label });
  const dimensions: Dimension[] = [];
  if (cards.has("sources")) dimensions.push("source");
  if (cards.has("countries")) dimensions.push("country");
  const range = resolveRange({ range: SHARE_IMAGE_RANGE.value }, now, site.timezone);
  const overview = await loadOverview(stats, site.id, range, dimensions, COUNTRIES, now);
  return shareWorld({ site, cards: link.cards, overview, rangeLabel: SHARE_IMAGE_RANGE.label });
}
