import { countryName } from "../dashboard/labels";
import { spokenSourceName } from "../dashboard/source-name";
import { formatMoney } from "../format";
import type { PairedRow } from "../insights/explain";
import { targetLabel } from "../problems/labels";
import type { Preset } from "../range";
import type { Highlight, TrafficMove } from "./highlights";

/**
 * Highlights in plain words, shared by the overview card and any other channel (email, Slack), so every place says
 * the same thing. No emoji, no jargon: "/pricing lost 40% of its Google visitors", "Reddit sent 3 buyers".
 * Goals are never "conversions" here: only a purchase is.
 */

/** How the period and the one before read inside a sentence: "this week" / "the week before". */
export interface PeriodWords {
  current: string;
  previous: string;
}

const WORDS: Record<Preset, PeriodWords> = {
  "24h": { current: "in the last 24 hours", previous: "the 24 hours before" },
  today: { current: "today", previous: "yesterday" },
  yesterday: { current: "yesterday", previous: "the day before" },
  "7d": { current: "this week", previous: "the week before" },
  "30d": { current: "this month", previous: "the month before" },
  "90d": { current: "in the last 90 days", previous: "the 90 days before" },
  "12m": { current: "this year", previous: "the year before" },
  "24m": { current: "in the last 2 years", previous: "the 2 years before" },
  custom: { current: "in this period", previous: "the period before" },
};

export function periodWords(preset: Preset): PeriodWords {
  return WORDS[preset];
}

/** "3 things to know this week", "1 thing to know today", "Nothing unusual this week". */
export function highlightsTitle(count: number, words: PeriodWords): string {
  if (count === 0) return `Nothing unusual ${words.current}`;
  return `${count} ${count === 1 ? "thing" : "things"} to know ${words.current}`;
}

const full = new Intl.NumberFormat("en-US");
const count = (n: number) => full.format(Math.round(n));
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/** "/" is the home page everywhere a page is named in words. */
export function pageName(path: string): string {
  return path === "/" ? "the home page" : path;
}

function sourceName(host: string): string {
  return host === "" ? "Direct visits" : spokenSourceName(host);
}

/** "40%" of a drop. */
function less(cur: number, prev: number): string {
  return `${Math.round(((prev - cur) / prev) * 100)}%`;
}

/** "40% more" or, from double on, "2.5× as many": a 300% rise reads better as 4×. */
function more(cur: number, prev: number, noun: string): string {
  const ratio = cur / prev;
  if (ratio >= 2) return `${ratio >= 10 ? Math.round(ratio) : Math.round(ratio * 10) / 10}× as many ${noun}`;
  return `${Math.round((ratio - 1) * 100)}% more ${noun}`;
}

/** The short figure a line leads with: "−40%", "+2.5×", "New", "Gone". */
export function changeFigure(cur: number, prev: number): string {
  if (prev === 0) return "New";
  if (cur === 0) return "Gone";
  const ratio = cur / prev;
  if (ratio >= 2) return `${ratio >= 10 ? Math.round(ratio) : Math.round(ratio * 10) / 10}×`;
  const pct = Math.round((ratio - 1) * 100);
  return `${pct < 0 ? "−" : "+"}${Math.abs(pct)}%`;
}

/** "312 visitors this week, 520 the week before". */
function beforeAndNow(cur: number, prev: number, w: PeriodWords, one = "visitor", many = "visitors"): string {
  return `${plural(cur, one, many)} ${w.current}, ${prev === 0 ? "none" : count(prev)} ${w.previous}`;
}

function sourceLine(m: TrafficMove, page: PairedRow | null, w: PeriodWords): { sentence: string; detail: string } {
  const source = sourceName(m.key);
  if (m.isNew) return { sentence: `New source: ${source} sent ${plural(m.current, "visitor", "visitors")}`, detail: `None ${w.previous}` };
  if (m.gone) return { sentence: `${source} sent no visitors ${w.current}`, detail: `${plural(m.previous, "visitor", "visitors")} ${w.previous}` };
  if (page) {
    const where = pageName(page.key);
    const detail = beforeAndNow(page.current, page.previous, w, `visitor from ${source}`, `visitors from ${source}`);
    if (page.current < page.previous) {
      return page.current === 0
        ? { sentence: `${source} stopped sending visitors to ${where}`, detail }
        : { sentence: `${capital(where)} lost ${less(page.current, page.previous)} of its ${source} visitors`, detail };
    }
    return page.previous === 0
      ? { sentence: `${source} started sending visitors to ${where}`, detail }
      : { sentence: `${source} sent ${more(page.current, page.previous, "visitors")} to ${where}`, detail };
  }
  if (m.key === "") {
    // Nobody "sent" direct visits: they are said as visits.
    const detail = beforeAndNow(m.current, m.previous, w, "direct visit", "direct visits");
    return m.current > m.previous
      ? { sentence: capital(more(m.current, m.previous, "direct visits")), detail }
      : { sentence: `${less(m.current, m.previous)} fewer direct visits`, detail };
  }
  const detail = beforeAndNow(m.current, m.previous, w);
  return m.current > m.previous
    ? { sentence: `${source} sent ${more(m.current, m.previous, "visitors")}`, detail }
    : { sentence: `${source} sent ${less(m.current, m.previous)} fewer visitors`, detail };
}

function pageLine(m: TrafficMove, w: PeriodWords): { sentence: string; detail: string } {
  const where = pageName(m.key);
  const detail = beforeAndNow(m.current, m.previous, w);
  if (m.isNew) return { sentence: `New page: ${where} got ${plural(m.current, "visitor", "visitors")}`, detail: `None ${w.previous}` };
  if (m.gone) return { sentence: `${capital(where)} got no visitors ${w.current}`, detail };
  return m.current > m.previous
    ? { sentence: `${capital(where)} got ${more(m.current, m.previous, "visitors")}`, detail }
    : { sentence: `${capital(where)} got ${less(m.current, m.previous)} fewer visitors`, detail };
}

function countryLine(m: TrafficMove, w: PeriodWords): { sentence: string; detail: string } {
  const country = m.key === "" ? "an unknown country" : countryName(m.key);
  const detail = beforeAndNow(m.current, m.previous, w);
  if (m.isNew) return { sentence: `New country: ${country}`, detail };
  if (m.gone) return { sentence: `No visitors from ${country} ${w.current}`, detail };
  return m.current > m.previous
    ? { sentence: `${capital(more(m.current, m.previous, "visitors"))} from ${country}`, detail }
    : { sentence: `${less(m.current, m.previous)} fewer visitors from ${country}`, detail };
}

const capital = (s: string) => (s.charAt(0) === "/" ? s : s.charAt(0).toUpperCase() + s.slice(1));

/** Where visitors to a broken page came from, in words: "a link on /blog", "news.ycombinator.com". */
function fromName(from: string): string {
  return from.startsWith("/") ? `a link on ${pageName(from)}` : spokenSourceName(from);
}

/** A highlight as a sentence, with one quieter line of numbers under it. */
export function highlightLine(h: Highlight, w: PeriodWords): { sentence: string; detail: string } {
  switch (h.kind) {
    case "traffic":
      if (h.move.dimension === "source") return sourceLine(h.move, h.page, w);
      if (h.move.dimension === "page") return pageLine(h.move, w);
      return countryLine(h.move, w);
    case "buyers": {
      const money = `${formatMoney(h.revenueCents, h.currency)} in purchases`;
      const before = h.previousBuyers === null ? "" : h.previousBuyers === 0 ? `, none ${w.previous}` : `, ${count(h.previousBuyers)} ${w.previous}`;
      return { sentence: `${sourceName(h.source)} sent ${plural(h.buyers, "buyer", "buyers")}`, detail: `${money}${before}` };
    }
    case "broken_page":
      return {
        sentence: `Broken page ${h.path} got ${plural(h.hits, "visit", "visits")}`,
        detail: h.from ? `Most came from ${fromName(h.from)}` : "Visitors opened a page that was not found",
      };
    case "rage_click": {
      const { name, kind } = targetLabel(h.target);
      return {
        sentence: `People kept clicking “${name}” on ${pageName(h.path)}`,
        detail: `${kind} clicked again and again ${plural(h.bursts, "time", "times")}, by ${plural(h.visitors, "visitor", "visitors")}`,
      };
    }
  }
}

/** The short figure on the line's tile, for a change; null when the sentence and its detail already say it all. */
export function highlightFigure(h: Highlight): string | null {
  if (h.kind !== "traffic") return null;
  return h.page ? changeFigure(h.page.current, h.page.previous) : changeFigure(h.move.current, h.move.previous);
}

/** One line of plain text per highlight, for emails, Slack and webhooks. */
export function highlightsText(items: readonly Highlight[], w: PeriodWords): string[] {
  return items.map((h) => {
    const { sentence, detail } = highlightLine(h, w);
    return `${sentence}. ${detail}.`;
  });
}
