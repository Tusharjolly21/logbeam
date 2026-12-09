import { countryName } from "../dashboard/labels";
import { pageLabel } from "../journeys/page-label";
import type { LiveEvent } from "./types";

/** Built-in events read as what the person did; their own name would mean nothing to most people. */
const AUTO_EVENT_VERBS: Record<string, string> = {
  outbound_click: "Clicked a link to another site",
  file_download: "Downloaded a file",
};

/** "just now", "42s ago", "3m ago", "1h ago". Future times (clock skew) read as "just now". */
export function timeAgo(iso: string, now: Date): string {
  const s = Math.floor((now.getTime() - Date.parse(iso)) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

/**
 * What happened, in a few words: "Viewed" and the page for a page view, "Did" and the event's name
 * for the site's own events, and a plain sentence with no target for the built-in link events.
 */
export function describeEvent(e: LiveEvent): { verb: string; target: string } {
  if (e.type === "pageview") return { verb: "Viewed", target: pageLabel(e.path || "/") };
  const auto = Object.hasOwn(AUTO_EVENT_VERBS, e.name) ? AUTO_EVENT_VERBS[e.name] : undefined;
  return auto ? { verb: auto, target: "" } : { verb: "Did", target: e.name };
}

/** Country, browser and device joined for a one-line caption, skipping unknowns. */
export function visitorDetails(e: Pick<LiveEvent, "device" | "browser" | "country">): string {
  const device = e.device.charAt(0).toUpperCase() + e.device.slice(1);
  return [e.country ? countryName(e.country) : "", e.browser, device].filter(Boolean).join(" · ");
}

/** A hue derived from the visitor label so the same visitor gets the same dot color in the feed. */
export function visitorHue(label: string): number {
  let h = 0;
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) % 360;
  return h;
}
