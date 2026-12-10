import { PLATFORM_INFO } from "./platforms";
import { zoneOffsetLabel } from "../timezone-names";
import type { Launch } from "./types";

/**
 * "Dec 8, 8:00 AM – Dec 9, 8:00 AM UTC+5:30": the launch window in `timeZone`, the day left out of the end when it is
 * the same. `withZone` false leaves the zone off, for pages that show it beside the text (ZoneTag).
 */
export function windowLabel(launch: Pick<Launch, "startsAt" | "endsAt">, timeZone: string, withZone = true): string {
  const day = new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" });
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
  const sameDay = day.format(launch.startsAt) === day.format(launch.endsAt);
  const clean = (s: string) => s.replace(/[  ]/g, " ");
  return clean(`${day.format(launch.startsAt)}, ${time.format(launch.startsAt)} – ${sameDay ? "" : `${day.format(launch.endsAt)}, `}${time.format(launch.endsAt)}${withZone ? ` ${zoneOffsetLabel(timeZone, launch.endsAt)}` : ""}`);
}

/** Text of a "Share on X" post: the recap sentence, tagged with the platform when it has a well-known one. */
export function shareText(launch: Pick<Launch, "platform">, sentence: string): string {
  const tag = launch.platform === "producthunt" ? " #ProductHunt" : launch.platform === "hackernews" ? " #ShowHN" : "";
  return `${sentence}${tag}`.slice(0, 260);
}

/** The X compose link for a recap. */
export function xShareUrl(text: string, url: string): string {
  return `https://x.com/intent/post?${new URLSearchParams({ text, url })}`;
}

export const platformName = (launch: Pick<Launch, "platform">) => PLATFORM_INFO[launch.platform].name;
