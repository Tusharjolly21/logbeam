import { countryName } from "../dashboard/labels";
import { formatCount } from "../format";
import { brandForHost, type BrandId } from "../icons/brands";
import { siteDomain } from "../icons/resolve";
import { windowLabel } from "./format";
import { PLATFORM_INFO } from "./platforms";
import type { LaunchRoom } from "./room";
import type { Launch, Platform } from "./types";

/** Which line icon a stat column carries. */
export type RecapStatKind = "visitors" | "pace" | "platform" | "goal" | "pageviews";

export interface RecapStat {
  kind: RecapStatKind;
  /** The column's name: "Visitors", "From Hacker News". */
  label: string;
  value: string;
  /** One muted line under the value: "in 24 hours", "65% of visitors". */
  note: string;
}

export interface RecapSource {
  /** What the row says: the referrer host, or "Direct / none". */
  label: string;
  /** Its bundled logo; null draws the globe line icon (never a letter tile). */
  brand: BrandId | null;
  visitors: string;
  /** Visitors over the top row's, 0 to 1, for the bar under the name. */
  share: number;
}

export interface RecapCard {
  title: string;
  /** The site's domain. */
  domain: string;
  platform: Platform;
  /** "Dec 6, 2:00 PM – Dec 7, 2:00 PM UTC". */
  window: string;
  /** Four columns, visitors first. */
  stats: RecapStat[];
  /** Visitors per hour, with an hour label on every sixth bar. */
  hours: { visitors: number; label: string | null }[];
  /** The busiest hour: its index in `hours`, its visitors and its time. Null without visitors. */
  peak: { index: number; value: string; label: string } | null;
  /** The top referrers, most visitors first. */
  sources: RecapSource[];
  /** Countries with visitors, most first, for the globe and its list. */
  countries: RecapCountry[];
}

export interface RecapCountry {
  /** ISO 3166-1 alpha-2, upper case. */
  code: string;
  name: string;
  visitors: number;
  /** Share of all visitors, "29%". */
  share: string;
}

export const RECAP_SOURCES = 5;
export const RECAP_COUNTRIES = 12;
const TICK_EVERY = 6;

const times = (x: number) => `${x >= 10 ? Math.round(x) : x.toFixed(1)}×`;
const pct = (part: number, whole: number) => {
  const p = (part / whole) * 100;
  return `${p >= 10 ? Math.round(p) : p.toFixed(1)}%`;
};

function span(ms: number): string {
  const h = Math.round(ms / 3_600_000);
  if (h < 1) return "under an hour";
  if (h < 48) return `${h} ${h === 1 ? "hour" : "hours"}`;
  return `${Math.round(h / 24)} days`;
}

function hourLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric" }).format(new Date(iso)).replace(/[  ]/g, " ");
}

function stats(launch: Pick<Launch, "platform">, room: LaunchRoom): RecapStat[] {
  const info = PLATFORM_INFO[launch.platform];
  const out: RecapStat[] = [{ kind: "visitors", label: "Visitors", value: formatCount(room.visitors), note: `in ${span(room.elapsedMs)}` }];
  if (room.lift !== null && room.lift >= 1.5) {
    out.push({ kind: "pace", label: "Pace", value: times(room.lift), note: `vs ${formatCount(Math.round(room.baselinePerHour))} an hour before` });
  }
  if (room.platformVisitors > 0 && launch.platform !== "other" && room.visitors > 0) {
    out.push({ kind: "platform", label: `From ${info.name}`, value: formatCount(room.platformVisitors), note: `${pct(room.platformVisitors, room.visitors)} of visitors` });
  }
  if (room.signups && room.signups.visitors > 0 && room.visitors > 0) {
    const label = room.signups.name.toLowerCase() === "sign up" ? "Signed up" : room.signups.name;
    out.push({ kind: "goal", label, value: formatCount(room.signups.visitors), note: `${pct(room.signups.visitors, room.visitors)} of visitors` });
  }
  if (out.length < 4) {
    const per = room.visitors > 0 ? room.pageviews / room.visitors : 0;
    out.push({ kind: "pageviews", label: "Pageviews", value: formatCount(room.pageviews), note: room.visitors > 0 ? `${per.toFixed(1)} per visitor` : "no visits yet" });
  }
  return out.slice(0, 4);
}

function sources(room: LaunchRoom): RecapSource[] {
  const rows = room.sources.slice(0, RECAP_SOURCES);
  const top = Math.max(1, ...rows.map((r) => r.visitors));
  return rows.map((r) => {
    const domain = siteDomain(r.key);
    return {
      label: r.key === "" ? "Direct / none" : (domain ?? r.key),
      brand: domain ? brandForHost(domain) : null,
      visitors: formatCount(r.visitors),
      share: r.visitors / top,
    };
  });
}

/**
 * What the recap's share image shows, worked out from the room: the launch and its window, four numbers (visitors,
 * then pace, platform visits and sign-ups when there are any, pageviews to fill), visitors per hour and the top
 * sources. Pure, so the image only lays it out.
 */
export function recapCard(launch: Pick<Launch, "name" | "platform" | "startsAt" | "endsAt">, site: { domain: string; timezone: string }, room: LaunchRoom): RecapCard {
  const series = room.series;
  const top = Math.max(0, ...series.map((p) => p.visitors));
  const peakAt = top > 0 ? series.findIndex((p) => p.visitors === top) : -1;
  return {
    title: launch.name.length > 48 ? `${launch.name.slice(0, 47)}…` : launch.name,
    domain: site.domain,
    platform: launch.platform,
    window: windowLabel(launch, site.timezone),
    stats: stats(launch, room),
    hours: series.map((p, i) => ({ visitors: p.visitors, label: i % TICK_EVERY === 0 ? hourLabel(p.t, site.timezone) : null })),
    peak: peakAt >= 0 ? { index: peakAt, value: formatCount(top), label: hourLabel(series[peakAt]!.t, site.timezone) } : null,
    sources: sources(room),
    countries: room.countries
      .filter((r) => /^[A-Za-z]{2}$/.test(r.key) && r.visitors > 0)
      .slice(0, RECAP_COUNTRIES)
      .map((r) => ({ code: r.key.toUpperCase(), name: countryName(r.key.toUpperCase()), visitors: r.visitors, share: room.visitors > 0 ? pct(r.visitors, room.visitors) : "0%" })),
  };
}
