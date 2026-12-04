import type { LiveEvent } from "./types";

/** "just now", "42s ago", "3m ago", "1h ago". Future times (clock skew) read as "just now". */
export function timeAgo(iso: string, now: Date): string {
  const s = Math.floor((now.getTime() - Date.parse(iso)) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

/** What happened, in a few words: the page for a page view, the event name for a custom event. */
export function describeEvent(e: LiveEvent): { verb: string; target: string } {
  return e.type === "pageview" ? { verb: "Viewed", target: e.path || "/" } : { verb: "Event", target: e.name };
}

/** Device, browser and country joined for a one-line caption, skipping unknowns. */
export function visitorDetails(e: Pick<LiveEvent, "device" | "browser" | "country">): string {
  return [e.country, e.browser, e.device].filter(Boolean).join(" · ");
}

/** A hue derived from the visitor label so the same visitor gets the same dot color in the feed. */
export function visitorHue(label: string): number {
  let h = 0;
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) % 360;
  return h;
}
