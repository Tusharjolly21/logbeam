import { formatMoney, formatRate, percentChange } from "../format";
import type { AttributionRow, RevenueSummary } from "../revenue/types";
import { changeNote, counted, markFor, plural, rowLabel, SHOT_ROWS, speakable, type CardShot, type ShotRow } from "./model";
import type { ShareOptions } from "./options";

/** Sources read for the revenue picture: enough to count them, while staying one small query. */
export const REVENUE_SOURCES_READ = 50;

export interface RevenueShotInput {
  options: Pick<ShareOptions, "hideNumbers">;
  site: { name: string; domain: string };
  rangeLabel: string;
  summary: RevenueSummary;
  previous: RevenueSummary;
  /** Net revenue by the source of each buyer's first visit, biggest first, in `summary.currency`. */
  sources: readonly AttributionRow[];
}

/** How a buyer with no referrer is named, as the Attribution table names them. */
const DIRECT = "Direct / none";

/** The period as it ends a short sentence: "in 30 days", "today", "on Dec 3", "from Dec 1 to Dec 5". */
export function periodPhrase(rangeLabel: string): string {
  const last = /^last (.+)$/i.exec(rangeLabel);
  if (last) return `in ${last[1]}`;
  if (/^(today|yesterday)$/i.test(rangeLabel)) return rangeLabel.toLowerCase();
  const [from, to] = rangeLabel.split(" – ");
  return to ? `from ${from} to ${to}` : `on ${from}`;
}

/**
 * What the site earned, as the data of its share image: the net revenue of the period in the headline, and where
 * the buyers first came from as rows and logo tiles ("29% of revenue came from Google"). Hidden numbers keep the
 * shares and the change on the period before, but never an amount or how many people paid.
 */
export function revenueShot(input: RevenueShotInput): CardShot {
  const { summary, previous, options, site, rangeLabel } = input;
  const currency = summary.currency;
  const period = rangeLabel.toLowerCase();
  const earning = input.sources.filter((r) => r.revenueCents > 0);
  const total = earning.reduce((s, r) => s + r.revenueCents, 0);
  const max = Math.max(1, ...earning.slice(0, SHOT_ROWS).map((r) => r.revenueCents));
  const rows: ShotRow[] = earning.slice(0, SHOT_ROWS).map((r) => ({
    key: r.key,
    label: speakable("source", rowLabel("source", r.key, DIRECT)),
    share: total > 0 ? formatRate(r.revenueCents / total) : "0%",
    bar: r.revenueCents / max,
    value: options.hideNumbers ? null : formatMoney(r.revenueCents, currency),
    mark: markFor("source", r.key),
  }));
  // Compare like with like: a change is only said when both periods earned in the same currency.
  const comparable = previous.currency === currency && currency !== "";
  const change = comparable ? changeNote(summary.netCents, previous.netCents, rangeLabel) : "";
  const pct = comparable ? percentChange(summary.netCents, previous.netCents) : null;
  const named = earning.filter((r) => r.key !== "").length;
  const top = rows.find((r) => r.key !== "") ?? rows[0];

  let headline: string;
  let sub: string;
  if (!currency) {
    headline = `No sales in the ${period}`;
    sub = site.domain;
  } else if (options.hideNumbers) {
    headline = top ? (top.key === "" ? `${top.share} of revenue came from direct visits` : `${top.share} of revenue came from ${top.label}`) : pct !== null && pct > 0 ? `Revenue up ${pct}% on the period before` : `Revenue in the ${period}`;
    sub = [change, named > 0 ? `from ${counted(named, false, "source", "sources")}` : ""].filter(Boolean).join(", ") || `Revenue over the ${period}`;
    sub = sub.charAt(0).toUpperCase() + sub.slice(1);
  } else {
    headline = `${formatMoney(summary.netCents, currency)} earned ${periodPhrase(rangeLabel)}`;
    const who = `${plural(summary.purchases, "sale", "sales")} from ${plural(summary.payingCustomers, "customer", "customers")}`;
    sub = change ? `${change.charAt(0).toUpperCase()}${change.slice(1)} · ${who}` : who.charAt(0).toUpperCase() + who.slice(1);
  }

  return {
    site: { name: site.name, domain: site.domain },
    range: rangeLabel,
    section: { title: "Revenue", tab: "By source", icon: "coin" },
    headline,
    sub,
    rows,
    hero: { kind: "logos" },
  };
}
