/**
 * Dimensions the dashboard can break page views down by.
 *
 * Each dimension is attributed in one of three ways:
 * - "event": every page view is grouped by its own value (page path, device...).
 * - "entry": every visitor-day is grouped by the value on its first page view. Referrers and
 *   UTM tags only appear on the landing URL, so grouping later page views by them would put
 *   most traffic under "direct / none".
 * - "exit": every visitor-day is grouped by the value on its last page view.
 *
 * `channel` groups each visit's referrer and UTM tags into a plain bucket (channels.ts).
 *
 * `region` and `city` keys name the place with its country (and region), see places.ts.
 *
 * `ai_source` is `source` narrowed to AI assistants (see ai-sources.ts): rows are the
 * referrer hosts that match, and everything else is left out.
 *
 * The storage adapters map each dimension to a column (ClickHouse) or a reader (memory);
 * both use `Record<Dimension, ...>` so adding a dimension here fails type checking until
 * every adapter supports it.
 */
export const DIMENSIONS = ["page", "entry_page", "exit_page", "hostname", "source", "channel", "ai_source", "utm_source", "utm_medium", "utm_campaign", "device", "browser", "os", "country", "region", "city"] as const;

export type Dimension = (typeof DIMENSIONS)[number];
export type Attribution = "event" | "entry" | "exit";

export const ATTRIBUTION: Record<Dimension, Attribution> = {
  page: "event",
  entry_page: "entry",
  exit_page: "exit",
  hostname: "event",
  source: "entry",
  channel: "entry",
  ai_source: "entry",
  utm_source: "entry",
  utm_medium: "entry",
  utm_campaign: "entry",
  device: "event",
  browser: "event",
  os: "event",
  country: "event",
  region: "event",
  city: "event",
};

export function isDimension(value: unknown): value is Dimension {
  return typeof value === "string" && (DIMENSIONS as readonly string[]).includes(value);
}
