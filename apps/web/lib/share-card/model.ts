import { canonicalReferrerHost } from "@logbeam/shared";
import { countryName } from "../dashboard/labels";
import { formatCount, formatDuration, formatRate, percentChange } from "../format";
import { brandForHost, brandIcon, type BrandId } from "../icons/brands";
import { rowIcon, siteDomain, type DeviceKind } from "../icons/resolve";
import { CHANNEL_LABELS, isChannel, type Channel } from "../stats/channels";
import type { Dimension } from "../stats/dimensions";
import { parsePlace, placeName } from "../stats/places";
import type { Engagement } from "../stats/sessions";
import type { Point, Row, Summary } from "../stats/types";
import { panelOf, type StatsCardId, type StatsShareOptions } from "./options";

/** What stands before a row's label in the image. Never a letter: a logo, a drawn glyph, or nothing. */
export type MarkRef =
  | { kind: "brand"; id: BrandId }
  | { kind: "device"; id: DeviceKind }
  | { kind: "channel"; id: Channel }
  /** Another site's favicon, fetched by the server; a globe when it cannot be had. */
  | { kind: "site"; domain: string }
  /** No referrer: the globe, as "Direct / none" shows everywhere else. */
  | { kind: "direct" };

export interface ShotRow {
  key: string;
  label: string;
  /** "38%" of the card's total. */
  share: string;
  /** Bar length, 0..1 against the biggest row. */
  bar: number;
  /** "862", or null when numbers are hidden. */
  value: string | null;
  mark: MarkRef | null;
}

export interface ShotStat {
  label: string;
  value: string;
  /** "↑ 39% on the 30 days before"; never a count when numbers are hidden. */
  note: string;
}

/** The big visual beside the words. */
export type ShotHero =
  /** Countries by visitors, heaviest first: "United States", "37%". */
  | { kind: "globe"; pins: { country: string; weight: number; label: string; share: string }[] }
  | { kind: "logos" }
  | { kind: "pages" }
  | { kind: "devices" }
  | { kind: "chart"; values: number[]; peak: number | null; caption: string; stats: ShotStat[] }
  /** The busiest goals as rings filled by the share of visitors who reached each, biggest first. */
  | { kind: "rings"; goals: { name: string; rate: number; share: string }[] }
  /** A funnel's steps as columns narrowing left to right, each by the share of starters still there. */
  | { kind: "funnel"; steps: { name: string; kept: number; share: string; drop: string | null }[] }
  /** The weekly returning grid, newest cohort last: each cell's rate 0..1 against `max`, null for a week to come. */
  | { kind: "grid"; rows: { label: string; cells: { rate: number | null; running: boolean }[] }[]; max: number };

export type SectionIcon = "chart" | "file" | "link" | "monitor" | "globe" | "pulse" | "coin" | "target" | "funnel" | "return";

/** Everything a share image shows, as plain data: the renderer only lays it out. */
export interface CardShot {
  site: { name: string; domain: string };
  /** "Last 30 days". */
  range: string;
  section: { title: string; tab: string | null; icon: SectionIcon };
  /** A live count (realtime) rather than a period: the eyebrow says so with a blue dot. */
  live?: boolean;
  headline: string;
  sub: string;
  rows: ShotRow[];
  hero: ShotHero;
}

export interface ShotInput {
  options: StatsShareOptions;
  site: { name: string; domain: string; timezone: string };
  rangeLabel: string;
  summary: Summary;
  previous: Summary;
  /** The overview chart's numbers; only read for the overview card. */
  engagement?: Engagement | null;
  series?: readonly Point[];
  /** The tab's rows, biggest first, as many as were read (more than are drawn, so the headline can count them). */
  rows: readonly Row[];
  /** True when `rows` was cut at the read limit, so the count is "500+". */
  rowsCapped?: boolean;
}

/** How many rows an image draws. */
export const SHOT_ROWS = 6;

const SECTION_ICON: Record<StatsCardId, SectionIcon> = { overview: "chart", pages: "file", sources: "link", devices: "monitor", countries: "globe" };

/** The name a row goes by in the image: countries spelt out, "/" as Home page, channels in words, sources by brand. */
export function rowLabel(dimension: Dimension, key: string, emptyLabel: string): string {
  if (key === "") return emptyLabel;
  switch (dimension) {
    case "country":
      return countryName(key.toUpperCase());
    case "region":
    case "city":
      return placeName(key);
    case "channel":
      return isChannel(key) ? CHANNEL_LABELS[key] : key;
    case "device":
      return key.charAt(0).toUpperCase() + key.slice(1);
    case "page":
    case "entry_page":
    case "exit_page":
      return key === "/" ? "Home page" : key;
    case "source":
    case "ai_source":
    case "utm_source": {
      const domain = siteDomain(canonicalReferrerHost(siteDomain(key) ?? key));
      return domain ?? key;
    }
    default:
      return key;
  }
}

/** Where a logo's title names the company rather than what people visit from. */
const SOURCE_NAMES: Partial<Record<BrandId, string>> = { hackernews: "Hacker News", chatgpt: "ChatGPT", x: "X", producthunt: "Product Hunt" };

/** A known source by the name people call it ("Google" for google.com, "Hacker News"); any other domain as it is. */
export function speakable(dimension: Dimension, label: string): string {
  if (dimension !== "source" && dimension !== "ai_source" && dimension !== "utm_source") return label;
  const domain = siteDomain(label);
  const id = domain ? brandForHost(domain) : null;
  return id ? (SOURCE_NAMES[id] ?? brandIcon(id).title) : label;
}

export function markFor(dimension: Dimension, key: string): MarkRef | null {
  if (dimension === "channel") return isChannel(key) ? { kind: "channel", id: key } : null;
  if (key === "" && (dimension === "source" || dimension === "ai_source" || dimension === "utm_source")) return { kind: "direct" };
  const icon = rowIcon(dimension, key, { remote: true });
  if (!icon) return null;
  if (icon.kind === "site") return { kind: "site", domain: icon.name };
  return icon;
}

function countryOf(dimension: Dimension, key: string): string | null {
  if (dimension === "country") return /^[A-Za-z]{2}$/.test(key) ? key.toUpperCase() : null;
  if (dimension === "region" || dimension === "city") return parsePlace(key)?.country.toUpperCase() ?? null;
  return null;
}

export const plural = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;
export const counted = (n: number, capped: boolean, one: string, many: string) => (capped ? `${formatCount(n)}+ ${many}` : plural(n, one, many));

/** "↑ 39% on the 30 days before", "same as the 7 days before", or "" with nothing to compare against. */
export function changeNote(current: number, previous: number, rangeLabel: string): string {
  const pct = percentChange(current, previous);
  const before = rangeLabel.replace(/^last /i, "");
  if (pct === null || !/^last /i.test(rangeLabel)) return pct === null ? "" : `${pct > 0 ? "↑" : pct < 0 ? "↓" : ""} ${Math.abs(pct)}% on the period before`.trim();
  return pct === 0 ? `same as the ${before} before` : `${pct > 0 ? "↑" : "↓"} ${Math.abs(pct)}% on the ${before} before`;
}

/**
 * The words of a breakdown card's image: a headline a person would say out loud ("Visitors from 34 countries",
 * "41% of visitors came from Google") and the line under it. Hidden numbers keep shares and how many places or
 * sources there are, but never how many people came.
 */
function breakdownWords(input: ShotInput, dimension: Dimension, rows: readonly ShotRow[], total: number): { headline: string; sub: string } {
  const { site, rangeLabel, options, rowsCapped = false } = input;
  const named = input.rows.filter((r) => r.key !== "").length;
  const top = rows.find((r) => r.key !== "") ?? rows[0];
  const period = rangeLabel.toLowerCase();
  const people = options.hideNumbers ? "Visitors" : `${formatCount(total)} visitors`;
  if (!top) return { headline: `No visits in ${period}`, sub: site.domain };
  const topName = top.label;
  switch (dimension) {
    case "country":
    case "region":
    case "city": {
      const what = { country: ["country", "countries"], region: ["region", "regions"], city: ["city", "cities"] }[dimension] as [string, string];
      return {
        headline: named === 1 ? `Every visitor came from ${topName}` : `Visitors from ${counted(named, rowsCapped, what[0], what[1])}`,
        sub: options.hideNumbers ? `Most came from ${topName} · ${period}` : `${formatCount(total)} people visited ${site.domain} in the ${period}`,
      };
    }
    case "source":
    case "utm_source": {
      // Lead with the busiest named source: "came from Google" says more than "came direct".
      const headline = top.key === "" ? `${top.share} of visitors came straight to the site` : `${top.share} of visitors came from ${topName}`;
      return { headline, sub: `${people} from ${counted(named, rowsCapped, "source", "sources")} in the ${period}` };
    }
    case "ai_source":
      return {
        headline: `${topName} sends the most AI visitors`,
        sub: options.hideNumbers ? `From ${counted(named, rowsCapped, "AI assistant", "AI assistants")} in the ${period}` : `${plural(total, "visitor", "visitors")} from AI assistants in the ${period}`,
      };
    case "channel":
      return { headline: `${rows[0]!.share} of visitors came from ${rows[0]!.label.toLowerCase()}`, sub: `${people} in the ${period}, by channel` };
    case "utm_medium":
    case "utm_campaign":
      return { headline: `Top ${dimension === "utm_medium" ? "medium" : "campaign"}: ${top.label}`, sub: `${top.share} of tagged visits in the ${period}` };
    case "page":
      return { headline: `Most visited: ${top.label}`, sub: options.hideNumbers ? `Across ${counted(named, rowsCapped, "page", "pages")} in the ${period}` : `${plural(input.summary.pageviews, "pageview", "pageviews")} across ${counted(named, rowsCapped, "page", "pages")} in the ${period}` };
    case "entry_page":
      return { headline: `Most people land on ${top.label}`, sub: `${top.share} of visits started there in the ${period}` };
    case "exit_page":
      return { headline: `Most people leave from ${top.label}`, sub: `${top.share} of visits ended there in the ${period}` };
    case "hostname":
      return { headline: `Most visits went to ${top.label}`, sub: `${people} across ${counted(named, rowsCapped, "hostname", "hostnames")} in the ${period}` };
    case "device":
      return { headline: `${top.share} of visitors are on ${top.label.toLowerCase()}`, sub: `${people} in the ${period}, by device` };
    case "browser":
    case "os":
      return { headline: `${top.share} of visitors use ${top.label}`, sub: `${people} in the ${period}, by ${dimension === "os" ? "operating system" : "browser"}` };
  }
}

const HERO: Record<Exclude<StatsCardId, "overview">, ShotHero["kind"]> = { pages: "pages", sources: "logos", devices: "devices", countries: "globe" };

/** A breakdown card (pages, sources, devices, locations) as the data of its share image. */
function breakdownShot(input: ShotInput, card: Exclude<StatsCardId, "overview">, dimension: Dimension): CardShot {
  const panel = panelOf(card)!;
  const tab = panel.tabs.find((t) => t.dimension === dimension) ?? panel.tabs[0];
  // Places and sources read the visitors; every list shares out of the rows' own total, as the card does on hover.
  const all = tab.hideEmpty ? input.rows.filter((r) => r.key !== "") : input.rows;
  const total = all.reduce((s, r) => s + r.visitors, 0) || input.summary.visitors;
  const max = Math.max(1, ...all.slice(0, SHOT_ROWS).map((r) => r.visitors));
  const rows: ShotRow[] = all.slice(0, SHOT_ROWS).map((r) => ({
    key: r.key,
    label: speakable(dimension, rowLabel(dimension, r.key, tab.emptyLabel)),
    share: total > 0 ? formatRate(r.visitors / total) : "0%",
    bar: r.visitors / max,
    value: input.options.hideNumbers ? null : formatCount(r.visitors),
    mark: markFor(dimension, r.key),
  }));
  const kind = HERO[card];
  const hero: ShotHero =
    kind === "globe"
      ? { kind: "globe", pins: aggregatePins(all.map((r) => ({ country: countryOf(dimension, r.key), weight: r.visitors })), total) }
      : ({ kind } as ShotHero);
  return {
    site: { name: input.site.name, domain: input.site.domain },
    range: input.rangeLabel,
    section: { title: panel.title, tab: panel.tabs.length > 1 ? tab.label : null, icon: SECTION_ICON[card] },
    ...breakdownWords(input, dimension, rows, total),
    rows,
    hero,
  };
}

/** One pin per country, visitors summed (the cities of one country light it once), heaviest first, named, weighted 0..1. */
export function aggregatePins(items: readonly { country: string | null; weight: number }[], total: number): { country: string; weight: number; label: string; share: string }[] {
  const by = new Map<string, number>();
  for (const { country, weight } of items) if (country && weight > 0) by.set(country, (by.get(country) ?? 0) + weight);
  const max = Math.max(0, ...by.values());
  // Weights are relative (the heaviest is 1): the globe only needs proportions, and hidden numbers stay hidden.
  return [...by]
    .sort((a, b) => b[1] - a[1])
    .map(([country, weight]) => ({ country, weight: weight / max, label: countryName(country), share: total > 0 ? formatRate(weight / total) : "0%" }));
}

/** The overview chart card: visitors over the period, with its four numbers. */
function overviewShot(input: ShotInput): CardShot {
  const { summary, previous, engagement, series = [], site, rangeLabel, options } = input;
  const period = rangeLabel.toLowerCase();
  const change = changeNote(summary.visitors, previous.visitors, rangeLabel);
  const pct = percentChange(summary.visitors, previous.visitors);
  const headline = options.hideNumbers
    ? pct !== null && pct > 0
      ? `Visitors up ${pct}% on the period before`
      : `Visitors in the ${period}`
    : `${plural(summary.visitors, "visitor", "visitors")} in the ${period}`;
  const values = series.map((p) => p.visitors);
  const top = Math.max(0, ...values);
  const peak = top > 0 ? values.indexOf(top) : null;
  const day = new Intl.DateTimeFormat("en-US", { timeZone: site.timezone, month: "short", day: "numeric" });
  const busiest = peak !== null && series[peak] ? day.format(new Date(series[peak].t)) : null;
  const stats: ShotStat[] = options.hideNumbers
    ? [
        { label: "Visitors", value: pct === null ? "–" : `${pct > 0 ? "+" : ""}${pct}%`, note: "on the period before" },
        { label: "Pageviews", value: formatPercentChange(summary.pageviews, previous.pageviews), note: "on the period before" },
        { label: "Bounce rate", value: formatRate(engagement && engagement.sessions > 0 ? engagement.bounces / engagement.sessions : null), note: "left after one page" },
        { label: "Visit duration", value: formatDuration(engagement?.medianDurationSeconds ?? null), note: "median visit" },
      ]
    : [
        { label: "Visitors", value: formatCount(summary.visitors), note: change },
        { label: "Pageviews", value: formatCount(summary.pageviews), note: summary.visitors > 0 ? `${(summary.pageviews / summary.visitors).toFixed(1)} per visitor` : "no visits yet" },
        { label: "Bounce rate", value: formatRate(engagement && engagement.sessions > 0 ? engagement.bounces / engagement.sessions : null), note: "left after one page" },
        { label: "Visit duration", value: formatDuration(engagement?.medianDurationSeconds ?? null), note: "median visit" },
      ];
  return {
    site: { name: site.name, domain: site.domain },
    range: rangeLabel,
    section: { title: "Visitors", tab: null, icon: "chart" },
    headline,
    // The brand line above already names the site.
    sub: options.hideNumbers || !change ? `Unique visitors over the ${period}` : change,
    rows: [],
    hero: {
      kind: "chart",
      values,
      peak,
      caption: busiest ? (options.hideNumbers ? `Busiest day: ${busiest}` : `Busiest day: ${busiest}, ${plural(top, "visitor", "visitors")}`) : "Visitors over time",
      stats,
    },
  };
}

function formatPercentChange(current: number, previous: number): string {
  const pct = percentChange(current, previous);
  return pct === null ? "–" : `${pct > 0 ? "+" : ""}${pct}%`;
}

/** The share image of a dashboard card (the overview chart or a breakdown), as data. */
export function buildShot(input: ShotInput): CardShot {
  const { card, dimension } = input.options;
  if (card === "overview") return overviewShot(input);
  return breakdownShot(input, card, dimension ?? panelOf(card)!.tabs[0].dimension);
}
