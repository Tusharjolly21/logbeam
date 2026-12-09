import type { ShareCard } from "@logbeam/sites";
import { countryName } from "../dashboard/labels";
import { formatCount, formatDuration, formatRate, percentChange } from "../format";
import { brandForHost, type BrandId } from "../icons/brands";
import { siteDomain } from "../icons/resolve";
import type { RecapCard } from "../launches/share-card";
import { PLATFORM_INFO } from "../launches/platforms";
import type { Overview } from "../stats/types";

/** Which line icon a number carries in the share image. */
export type ShotIcon = "visitors" | "pace" | "pageviews" | "goal" | "bounce" | "duration" | "link";

export interface ShotStat {
  icon: ShotIcon;
  /** A logo drawn instead of the icon ("From Hacker News"). */
  brand: BrandId | null;
  label: string;
  value: string;
  note: string;
}

export interface ShotCountry {
  /** ISO 3166-1 alpha-2, upper case. */
  code: string;
  name: string;
  visitors: number;
  /** "39%" of all visitors. */
  share: string;
}

/**
 * What the world shot shows, whatever it is about: a launch recap or a public dashboard. A large dotted globe with
 * the countries lit, and on the left the title, up to four numbers, a strip of bars and the top source.
 */
export interface WorldShotData {
  /** Next to the LogBeam name: "Launch recap", "Public dashboard". */
  eyebrow: string;
  title: string;
  /** The tile before the title: a bundled logo, or a line icon. Never a letter. */
  mark: BrandId | "rocket" | "globe";
  subtitle: string;
  stats: ShotStat[];
  bars: { values: number[]; peak: number | null; caption: string } | null;
  /** "Mostly from [logo] news.ycombinator.com". */
  lead: { brand: BrandId | null; label: string } | null;
  countries: ShotCountry[];
}

const RECAP_ICONS: Record<RecapCard["stats"][number]["kind"], ShotIcon> = { visitors: "visitors", pace: "pace", platform: "link", goal: "goal", pageviews: "pageviews" };

/** A launch recap as the world shot. */
export function recapWorld(card: RecapCard): WorldShotData {
  const brand = PLATFORM_INFO[card.platform].brand;
  const top = card.sources.find((s) => s.brand);
  return {
    eyebrow: "Launch recap",
    title: card.title,
    mark: brand ?? "rocket",
    subtitle: `${card.domain} · ${card.window}`,
    stats: card.stats.map((s) => ({ icon: RECAP_ICONS[s.kind], brand: s.kind === "platform" ? brand : null, label: s.label, value: s.value, note: s.note })),
    bars:
      card.hours.length > 0
        ? { values: card.hours.map((h) => h.visitors), peak: card.peak?.index ?? null, caption: card.peak ? `Visitors per hour · busiest ${card.peak.label}, ${card.peak.value} visitors` : "Visitors per hour" }
        : null,
    lead: top ? { brand: top.brand, label: top.label } : null,
    countries: card.countries,
  };
}

export interface ShareWorldInput {
  site: { name: string; domain: string; timezone: string };
  /** The cards the owner shows: the image shows no more than the page. */
  cards: readonly ShareCard[];
  /** Null when none of the chart, sources or countries cards is on: nothing is read. */
  overview: Overview | null;
  /** "Last 30 days". */
  rangeLabel: string;
}

const MAX_COUNTRIES = 12;

function change(current: number, previous: number, period: string): string {
  const pct = percentChange(current, previous);
  if (pct === null) return period;
  return pct === 0 ? `same as the ${period.replace(/^last /i, "")} before` : `${pct > 0 ? "↑" : "↓"} ${Math.abs(pct)}% on the ${period.replace(/^last /i, "")} before`;
}

/**
 * A public dashboard as the world shot. It holds only what the page shows: numbers and bars with the chart card,
 * the top source with sources, lit countries with countries.
 */
export function shareWorld({ site, cards, overview, rangeLabel }: ShareWorldInput): WorldShotData {
  const on = new Set(cards);
  const ownDomain = siteDomain(site.domain);
  const head = {
    eyebrow: "Public dashboard",
    title: site.name.length > 40 ? `${site.name.slice(0, 39)}…` : site.name,
    mark: (ownDomain && brandForHost(ownDomain)) || ("globe" as const),
    // A site named after its domain would say it twice.
    subtitle: site.name.trim().toLowerCase() === site.domain.toLowerCase() ? rangeLabel : `${site.domain} · ${rangeLabel}`,
  };
  if (!overview) return { ...head, stats: [], bars: null, lead: null, countries: [] };
  const { summary, previous, engagement, series, breakdowns } = overview;
  const period = rangeLabel.toLowerCase();
  const stats: ShotStat[] = on.has("chart")
    ? [
        { icon: "visitors", brand: null, label: "Visitors", value: formatCount(summary.visitors), note: change(summary.visitors, previous.visitors, period) },
        { icon: "pageviews", brand: null, label: "Pageviews", value: formatCount(summary.pageviews), note: summary.visitors > 0 ? `${(summary.pageviews / summary.visitors).toFixed(1)} per visitor` : "no visits yet" },
        { icon: "bounce", brand: null, label: "Bounce rate", value: formatRate(engagement.sessions > 0 ? engagement.bounces / engagement.sessions : null), note: "left after one page" },
        { icon: "duration", brand: null, label: "Visit duration", value: formatDuration(engagement.medianDurationSeconds), note: "median visit" },
      ]
    : [];
  const values = series.map((p) => p.visitors);
  const top = Math.max(0, ...values);
  const peakAt = top > 0 ? values.indexOf(top) : -1;
  const day = new Intl.DateTimeFormat("en-US", { timeZone: site.timezone, month: "short", day: "numeric" });
  const bars =
    on.has("chart") && values.length > 1
      ? { values, peak: peakAt >= 0 ? peakAt : null, caption: peakAt >= 0 ? `Visitors per day · busiest ${day.format(new Date(series[peakAt]!.t))}, ${formatCount(top)} visitors` : "Visitors per day" }
      : null;
  const source = on.has("sources") ? (breakdowns.source ?? []).find((r) => r.key !== "") : undefined;
  const sourceDomain = source ? siteDomain(source.key) : null;
  const countries = on.has("countries")
    ? (breakdowns.country ?? [])
        .filter((r) => /^[A-Za-z]{2}$/.test(r.key) && r.visitors > 0)
        .slice(0, MAX_COUNTRIES)
        .map((r) => {
          const code = r.key.toUpperCase();
          return { code, name: countryName(code), visitors: r.visitors, share: summary.visitors > 0 ? formatRate(r.visitors / summary.visitors) : "0%" };
        })
    : [];
  return {
    ...head,
    stats,
    bars,
    lead: source ? { brand: sourceDomain ? brandForHost(sourceDomain) : null, label: sourceDomain ?? source.key } : null,
    countries,
  };
}
