import { countryName } from "../dashboard/labels";
import type { LiveEvent } from "./types";

export type FeedKind = "all" | "pageview" | "event";

export const FEED_KINDS: readonly { value: FeedKind; label: string }[] = [
  { value: "all", label: "All events" },
  { value: "pageview", label: "Page views" },
  { value: "event", label: "Custom events" },
];

export function isFeedKind(value: string): value is FeedKind {
  return FEED_KINDS.some((k) => k.value === value);
}

/** The text a search matches against: everything the feed row shows for the event. */
function haystack(e: LiveEvent): string {
  return [e.name, e.path, e.referrer, e.country, countryName(e.country), e.device, e.browser, e.visitor, e.person?.name ?? ""].join("\n").toLowerCase();
}

/**
 * Narrows the live feed by event kind and a free-text search. Every word of the search must
 * appear somewhere in the row (case-insensitive), so "pricing google" finds pricing views from Google.
 */
export function filterFeed(feed: readonly LiveEvent[], opts: { kind: FeedKind; query: string }): LiveEvent[] {
  const words = opts.query.toLowerCase().split(/\s+/).filter(Boolean);
  return feed.filter((e) => {
    if (opts.kind !== "all" && e.type !== opts.kind) return false;
    if (words.length === 0) return true;
    const text = haystack(e);
    return words.every((w) => text.includes(w));
  });
}
