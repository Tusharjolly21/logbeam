import { formatCount } from "../format";
import { PLATFORM_INFO } from "./platforms";
import type { LaunchRoom } from "./room";
import type { Launch } from "./types";

export interface RecapCard {
  title: string;
  subtitle: string;
  /** Up to three big numbers, most important first. */
  figures: { value: string; label: string }[];
}

const times = (x: number) => `${x >= 10 ? Math.round(x) : x.toFixed(1)}×`;

/** What the recap's share image says: the launch, the site, and its three most telling numbers. */
export function recapCard(launch: Pick<Launch, "name" | "platform">, site: { name: string; domain: string }, room: LaunchRoom): RecapCard {
  const info = PLATFORM_INFO[launch.platform];
  const figures: RecapCard["figures"] = [{ value: formatCount(room.visitors), label: room.visitors === 1 ? "visitor" : "visitors" }];
  if (room.lift !== null && room.lift >= 1.5) figures.push({ value: times(room.lift), label: "the usual pace" });
  if (room.platformVisitors > 0 && launch.platform !== "other") figures.push({ value: formatCount(room.platformVisitors), label: `from ${info.name}` });
  if (room.signups && room.signups.visitors > 0) figures.push({ value: formatCount(room.signups.visitors), label: room.signups.name.toLowerCase() });
  if (figures.length < 3) figures.push({ value: formatCount(room.pageviews), label: "pageviews" });
  return {
    title: launch.name.length > 48 ? `${launch.name.slice(0, 47)}…` : launch.name,
    subtitle: launch.platform === "other" ? site.domain : `${site.domain} on ${info.name}`,
    figures: figures.slice(0, 3),
  };
}
