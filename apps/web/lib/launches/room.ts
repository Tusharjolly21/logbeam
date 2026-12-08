import type { GoalMatcher } from "../goals/types";
import type { DateRange } from "../range";
import type { RevenueStats } from "../revenue/types";
import type { GoalStats, Point, Row, StatsSource } from "../stats/types";
import { isPlatformHost, PLATFORM_INFO } from "./platforms";
import type { Launch } from "./types";

/**
 * Everything the launch room and its recap show, read from the same stats the dashboard uses over the launch
 * window (from its start to now, or to its end once it is over). Pure helpers below the loader do the sums, so
 * the live room, the recap page and its sentence agree.
 */

export type Phase = "upcoming" | "live" | "ended";

export interface LaunchRoom {
  phase: Phase;
  /** How far into the window now is, 0 before the start and the full length after the end. */
  elapsedMs: number;
  durationMs: number;
  visitors: number;
  pageviews: number;
  /** Visits whose first page view came from the launch platform's hosts. */
  platformVisitors: number;
  /** Visitors per hour over the 7 days before the launch, the "normal" the lift compares with. */
  baselinePerHour: number;
  /** Visitors per hour during the launch over the baseline; null without a baseline or before the start. */
  lift: number | null;
  /** Hourly, from the start to now (or the end). */
  series: Point[];
  peak: Point | null;
  sources: Row[];
  countries: Row[];
  devices: Row[];
  landingPages: Row[];
  /** Conversions of the launch's sign-up goal, when it has one. */
  signups: { name: string; visitors: number; conversions: number } | null;
  revenue: { currency: string; netCents: number; purchases: number } | null;
}

const HOUR = 3_600_000;
export const BASELINE_DAYS = 7;
export const ROOM_ROWS = 8;

export function phaseOf(launch: Pick<Launch, "startsAt" | "endsAt">, now: Date): Phase {
  if (now < launch.startsAt) return "upcoming";
  return now < launch.endsAt ? "live" : "ended";
}

/** The window read so far: from the start to now, never past the end. Hourly buckets in the site's time zone. */
export function launchRange(launch: Pick<Launch, "startsAt" | "endsAt">, now: Date, timeZone: string): DateRange {
  const end = new Date(Math.min(Math.max(now.getTime(), launch.startsAt.getTime()), launch.endsAt.getTime()));
  return { preset: "custom", start: launch.startsAt, end, interval: "hour", timeZone };
}

export function baselineRange(launch: Pick<Launch, "startsAt">, timeZone: string): DateRange {
  return { preset: "custom", start: new Date(launch.startsAt.getTime() - BASELINE_DAYS * 24 * HOUR), end: launch.startsAt, interval: "day", timeZone };
}

/** Busiest hour; the earliest one on a tie. */
export function peakOf(series: readonly Point[]): Point | null {
  return series.reduce<Point | null>((best, p) => (p.visitors > 0 && (!best || p.visitors > best.visitors) ? p : best), null);
}

export function platformVisits(launch: Pick<Launch, "platform">, sources: readonly Row[]): number {
  return sources.filter((r) => r.key !== "" && isPlatformHost(launch.platform, r.key)).reduce((n, r) => n + r.visitors, 0);
}

export function liftOf(visitors: number, elapsedMs: number, baselinePerHour: number): number | null {
  if (baselinePerHour <= 0 || elapsedMs < HOUR / 4) return null;
  return visitors / (elapsedMs / HOUR) / baselinePerHour;
}

export interface RoomDeps {
  stats: StatsSource & GoalStats & Pick<RevenueStats, "revenueSummary">;
  /** The sign-up goal, when the launch has one that still exists. */
  goal: (GoalMatcher & { name: string }) | null;
}

export async function loadLaunchRoom({ stats, goal }: RoomDeps, launch: Launch, now: Date, timeZone: string): Promise<LaunchRoom> {
  const phase = phaseOf(launch, now);
  const durationMs = launch.endsAt.getTime() - launch.startsAt.getTime();
  const range = launchRange(launch, now, timeZone);
  const elapsedMs = range.end.getTime() - range.start.getTime();
  const base = baselineRange(launch, timeZone);
  const started = phase !== "upcoming";

  const [summary, series, sources, countries, devices, landingPages, baseline, conversions, revenue] = await Promise.all([
    started ? stats.summary(launch.siteId, range) : { visitors: 0, pageviews: 0 },
    started ? stats.series(launch.siteId, range, now) : [],
    // Every source the room can show plus enough to count the platform's own hosts (they can be several).
    started ? stats.breakdown(launch.siteId, range, "source", 50) : [],
    started ? stats.breakdown(launch.siteId, range, "country", ROOM_ROWS) : [],
    started ? stats.breakdown(launch.siteId, range, "device", ROOM_ROWS) : [],
    started ? stats.breakdown(launch.siteId, range, "entry_page", ROOM_ROWS) : [],
    stats.summary(launch.siteId, base),
    started && goal ? stats.goalConversions(launch.siteId, range, [goal]) : null,
    started ? stats.revenueSummary(launch.siteId, range) : null,
  ]);
  const baselinePerHour = baseline.visitors / (BASELINE_DAYS * 24);
  return {
    phase,
    elapsedMs,
    durationMs,
    visitors: summary.visitors,
    pageviews: summary.pageviews,
    platformVisitors: platformVisits(launch, sources),
    baselinePerHour,
    lift: started ? liftOf(summary.visitors, elapsedMs, baselinePerHour) : null,
    series,
    peak: peakOf(series),
    sources: sources.slice(0, ROOM_ROWS),
    countries,
    devices,
    landingPages,
    signups: goal && conversions?.[0] ? { name: goal.name, ...conversions[0] } : null,
    revenue: revenue && revenue.currency !== "" ? { currency: revenue.currency, netCents: revenue.netCents, purchases: revenue.purchases } : null,
  };
}

const num = (n: number) => Math.round(n).toLocaleString("en-US");

function span(ms: number): string {
  const h = Math.round(ms / HOUR);
  if (h < 1) return `${Math.max(1, Math.round(ms / 60_000))} minutes`;
  if (h < 48) return `${h} ${h === 1 ? "hour" : "hours"}`;
  const d = Math.round(h / 24);
  return `${d} days`;
}

/**
 * The recap in one sentence: "Your Show HN brought 1,240 visitors in 24 hours, 6.2× a normal day's pace. 812 came
 * straight from Hacker News, and 41 signed up." Used on the recap page, its share image and the room's header.
 */
export function recapSentence(launch: Pick<Launch, "name" | "platform">, room: LaunchRoom): string {
  if (room.phase === "upcoming") return `${launch.name} has not started yet.`;
  const parts = [`${launch.name} brought ${num(room.visitors)} ${room.visitors === 1 ? "visitor" : "visitors"} in ${span(room.elapsedMs)}`];
  if (room.lift !== null && room.lift >= 1.5) parts[0] += `, ${room.lift >= 10 ? Math.round(room.lift) : room.lift.toFixed(1)}× the usual pace`;
  parts[0] += ".";
  const extra: string[] = [];
  if (room.platformVisitors > 0 && launch.platform !== "other") extra.push(`${num(room.platformVisitors)} came straight from ${PLATFORM_INFO[launch.platform].name}`);
  if (room.signups && room.signups.visitors > 0) extra.push(`${num(room.signups.visitors)} ${room.signups.visitors === 1 ? "visitor" : "visitors"} reached ${room.signups.name}`);
  if (extra.length > 0) parts.push(`${extra.join(", and ")}.`.replace(/^./, (c) => c.toUpperCase()));
  return parts.join(" ");
}
