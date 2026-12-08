import { formatCount } from "../format";
import { PLATFORM_INFO } from "./platforms";
import type { LaunchRoom } from "./room";
import type { Launch } from "./types";

export interface RecapCard {
  title: string;
  /** "logbeam.io on Hacker News". */
  subtitle: string;
  /** The headline number and what it counts: "982", "visitors in 24 hours". */
  hero: { value: string; label: string };
  /** Up to three more numbers, most telling first. */
  stats: { value: string; label: string }[];
  /** Visitors per hour, for the spike drawn under the numbers. */
  series: number[];
  /** The busiest hour: its index in `series` and a label for it. Null without visitors. */
  peak: { index: number; label: string } | null;
}

const times = (x: number) => `${x >= 10 ? Math.round(x) : x.toFixed(1)}×`;

function span(ms: number): string {
  const h = Math.round(ms / 3_600_000);
  if (h < 1) return "under an hour";
  if (h < 48) return `${h} ${h === 1 ? "hour" : "hours"}`;
  return `${Math.round(h / 24)} days`;
}

/** What the recap's share image says: the launch, the site, its headline number, three more and the hourly spike. */
export function recapCard(launch: Pick<Launch, "name" | "platform">, site: { name: string; domain: string }, room: LaunchRoom): RecapCard {
  const info = PLATFORM_INFO[launch.platform];
  const stats: RecapCard["stats"] = [];
  if (room.lift !== null && room.lift >= 1.5) stats.push({ value: times(room.lift), label: "the usual pace" });
  if (room.platformVisitors > 0 && launch.platform !== "other") stats.push({ value: formatCount(room.platformVisitors), label: `from ${info.name}` });
  if (room.signups && room.signups.visitors > 0) stats.push({ value: formatCount(room.signups.visitors), label: room.signups.name.toLowerCase() === "sign up" ? "signed up" : `reached ${room.signups.name}` });
  if (stats.length < 3) stats.push({ value: formatCount(room.pageviews), label: "pageviews" });
  const series = room.series.map((p) => p.visitors);
  const top = Math.max(0, ...series);
  return {
    title: launch.name.length > 48 ? `${launch.name.slice(0, 47)}…` : launch.name,
    subtitle: launch.platform === "other" ? site.domain : `${site.domain} on ${info.name}`,
    hero: { value: formatCount(room.visitors), label: `${room.visitors === 1 ? "visitor" : "visitors"} in ${span(room.elapsedMs)}` },
    stats: stats.slice(0, 3),
    series,
    peak: top > 0 ? { index: series.indexOf(top), label: `Peak: ${formatCount(top)} an hour` } : null,
  };
}
