import { renderEmail, type EmailList, type EmailStat } from "@logbeam/mailer";
import { emailLogo } from "../brand/files";
import { formatDuration, formatMoney, formatRate, percentChange } from "../format";
import { hrefWith } from "../dashboard/href";
import { addDays, formatLocalDate, localDate, type LocalDate } from "../timezone";
import { bounceRate } from "../stats/sessions";
import type { Row } from "../stats/types";
import type { ReportData } from "./data";
import type { ReportPeriod } from "./period";
import type { ReportFrequency } from "./types";

export interface ReportEmailInput {
  site: { id: string; name: string; domain: string };
  period: ReportPeriod;
  data: ReportData;
  /** The app's address, e.g. https://logbeam.io. */
  baseUrl: string;
  /** Null in the settings preview, where there is nothing to stop yet. */
  unsubscribeToken: string | null;
}

export interface ReportEmail {
  subject: string;
  html: string;
  text: string;
  /** One-click unsubscribe for the List-Unsubscribe header: answers a POST (RFC 8058). Https apps only. */
  unsubscribeUrl: string | null;
}

const full = new Intl.NumberFormat("en");
const shortDay = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

const NOUN: Record<ReportFrequency, string> = { weekly: "week", monthly: "month" };
const TITLE: Record<ReportFrequency, string> = { weekly: "Weekly report", monthly: "Monthly report" };

/** "Nov 30 – Dec 6, 2026" for a week, "November 2026" for a month. */
export function periodLabel(period: ReportPeriod): string {
  const { first, last } = periodDays(period);
  if (period.frequency === "monthly") return monthName.format(asUtc(first));
  return `${shortDay.format(asUtc(first))} – ${longDay.format(asUtc(last))}`;
}

/** First and last calendar day of the period, in the site's time zone. */
function periodDays(period: ReportPeriod): { first: LocalDate; last: LocalDate } {
  const { start, end, timeZone } = period.range;
  return { first: localDate(start, timeZone), last: addDays(localDate(end, timeZone), -1) };
}

/** A calendar day as midnight UTC, for the UTC formatters above. */
const asUtc = (d: LocalDate) => new Date(Date.UTC(d.year, d.month - 1, d.day));

/** A tile's change line. `lowerIsBetter` (bounce rate) flips which way is green. */
function change(pct: number | null, lowerIsBetter = false): EmailStat["change"] {
  if (pct === null) return undefined;
  if (pct === 0) return { text: "0%", direction: "flat", tone: "neutral" };
  const up = pct > 0;
  return { text: `${Math.abs(pct)}%`, direction: up ? "up" : "down", tone: up !== lowerIsBetter ? "good" : "bad" };
}

function stats(d: ReportData): EmailStat[] {
  const bounce = bounceRate(d.engagement);
  const bounceBefore = bounceRate(d.previousEngagement);
  const duration = d.engagement.medianDurationSeconds;
  const durationBefore = d.previousEngagement.medianDurationSeconds;
  const tiles: EmailStat[] = [
    { label: "Unique visitors", value: full.format(d.summary.visitors), change: change(percentChange(d.summary.visitors, d.previous.visitors)) },
    { label: "Pageviews", value: full.format(d.summary.pageviews), change: change(percentChange(d.summary.pageviews, d.previous.pageviews)) },
    { label: "Bounce rate", value: formatRate(bounce), change: change(bounce === null || bounceBefore === null ? null : percentChange(bounce, bounceBefore), true) },
    { label: "Visit duration", value: formatDuration(duration), change: change(duration === null || durationBefore === null ? null : percentChange(duration, durationBefore)) },
  ];
  if (d.revenue) {
    tiles.push(
      { label: "Revenue", value: formatMoney(d.revenue.netCents, d.revenue.currency), change: change(d.revenue.netChange) },
      { label: "Revenue / visitor", value: formatMoney(d.revenue.perVisitorCents, d.revenue.currency), change: change(d.revenue.perVisitorChange) },
    );
  }
  return tiles;
}

function list(title: string, rows: Row[], label: (key: string) => string, empty: string): EmailList {
  const top = Math.max(1, ...rows.map((r) => r.visitors));
  return { title, valueLabel: "Visitors", empty, rows: rows.map((r) => ({ label: label(r.key), value: full.format(r.visitors), share: r.visitors / top })) };
}

/** The subject line leads with the number people care about most. */
function subject(input: ReportEmailInput): string {
  const { data, period, site } = input;
  const pct = percentChange(data.summary.visitors, data.previous.visitors);
  const trend = pct === null || pct === 0 ? "" : pct > 0 ? ` (up ${pct}%)` : ` (down ${Math.abs(pct)}%)`;
  const visitors = `${full.format(data.summary.visitors)} ${data.summary.visitors === 1 ? "visitor" : "visitors"}`;
  return `${site.name}: ${visitors} last ${NOUN[period.frequency]}${trend}`;
}

/** The weekly or monthly report email for one site. */
export function reportEmail(input: ReportEmailInput): ReportEmail {
  const { site, period, data, baseUrl, unsubscribeToken } = input;
  const noun = NOUN[period.frequency];
  const dashboard = hrefWith(`${baseUrl}/dashboard/${encodeURIComponent(site.id)}`, { range: "custom", from: formatLocalDate(periodDays(period).first), to: formatLocalDate(periodDays(period).last) }, {});
  const token = unsubscribeToken ? encodeURIComponent(unsubscribeToken) : null;
  // The link in the email opens a page with a button (link checkers that open every link must not
  // unsubscribe anyone); the header's link is for the inbox's own Unsubscribe button, which POSTs.
  const unsubscribePage = token ? `${baseUrl}/unsubscribe?token=${token}` : null;
  // RFC 8058 one-click needs https, so a local or plain-http install only gets the link in the body.
  const unsubscribeUrl = token && baseUrl.startsWith("https://") ? `${baseUrl}/api/unsubscribe?token=${token}` : null;
  const body = renderEmail({
    eyebrow: `${TITLE[period.frequency]} · ${periodLabel(period)}`,
    heading: site.name,
    paragraphs: [`How ${site.domain} did last ${noun}, compared with the ${noun} before.`],
    stats: stats(data),
    lists: [
      list("Top pages", data.pages, (k) => k || "(unknown)", `No page views last ${noun}.`),
      list("Top sources", data.sources, (k) => k || "Direct / none", `No visits last ${noun}.`),
    ],
    action: { label: "Open the full report", url: dashboard },
    footnote: `Days follow the site's time zone (${period.range.timeZone.replaceAll("_", " ")}), like the dashboard. You get this because you turned on ${period.frequency} reports for ${site.name} in LogBeam.`,
    links: [
      { label: "Manage email reports", url: `${baseUrl}/settings/notifications` },
      ...(unsubscribePage ? [{ label: `Unsubscribe from this ${period.frequency} report`, url: unsubscribePage }] : []),
    ],
    logo: emailLogo(baseUrl),
  });
  return { subject: subject(input), ...body, unsubscribeUrl };
}
