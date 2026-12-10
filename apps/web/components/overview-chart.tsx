"use client";

import { useState, type ReactNode } from "react";
import { axisLabel, bucketTitle, dayStart, partBucketTitle, formatCount, formatDuration, formatMoney, formatRate, percentChange } from "@/lib/format";
import { ZoneFootnote } from "./zone-footnote";
import { noteMarkers } from "@/lib/notes/markers";
import type { ChartRevenue } from "@/lib/revenue/chart";
import type { RevenueKpis } from "@/lib/revenue/kpis";
import { bounceRate, type Engagement } from "@/lib/stats/sessions";
import { alignSeries } from "@/lib/stats/compare";
import type { Point, Summary } from "@/lib/stats/types";
import { AllMetrics } from "./all-metrics";
import { ChartNotes, type NoteView } from "./chart-notes";
import { CountUp } from "./count-up";
import { BounceIcon, CardIcon, ClockIcon, CoinIcon, EyeIcon, PeopleIcon, TargetIcon } from "./icons";
import { Kpi, KpiStrip } from "./kpi";
import { LineChart } from "./line-chart";
import { notCountedPoints } from "@/lib/insights/period";
import { bucketEnd, INTERVAL_LABELS, type Interval } from "@/lib/range";
import { bucketStart } from "@/lib/timezone";
import { Segmented } from "./segmented";

type Metric = "visitors" | "pageviews";
const METRICS: { key: Metric; label: string; icon: ReactNode }[] = [
  { key: "visitors", label: "Unique visitors", icon: <PeopleIcon /> },
  { key: "pageviews", label: "Pageviews", icon: <EyeIcon /> },
];

export function OverviewChart({
  series,
  summary,
  previous,
  engagement,
  previousEngagement,
  revenue = null,
  chartRevenue = null,
  remoteIcons = false,
  interval,
  notes = [],
  siteId,
  canEditNotes = false,
  today,
  timeZone = "UTC",
  axis,
  inProgress = false,
  countingSince = null,
  zoneLabel,
  settingsHref,
  compare = null,
  share = null,
  intervals = [],
}: {
  series: Point[];
  summary: Summary;
  previous: Summary;
  engagement: Engagement;
  previousEngagement: Engagement;
  /** Left out when the site has no revenue. */
  revenue?: RevenueKpis | null;
  /** Purchases bucket by bucket, drawn as revenue bars with buyers' source logos. Left out without revenue. */
  chartRevenue?: ChartRevenue | null;
  /** Lets purchase marks use fetched favicons for sources with no bundled logo. */
  remoteIcons?: boolean;
  interval: Interval;
  /** Notes inside the charted period, shown as markers and in a list under the chart. */
  notes?: NoteView[];
  siteId: string;
  canEditNotes?: boolean;
  /** Today as "YYYY-MM-DD" in the site's time zone, the default day for a new note. */
  today: string;
  /** The site's time zone: buckets are its hours and days. */
  timeZone?: string;
  /**
   * Start of every bucket of the whole period, ISO, including those still ahead ("Today" at noon: all 24 hours),
   * so the axis always shows the full period and the line stops at now. Defaults to the points' own times.
   */
  axis?: string[];
  /** The last point is still counting (this hour or today), drawn dashed. */
  inProgress?: boolean;
  /** When LogBeam counted the site's first visit (ISO): earlier points are marked "not counted yet". */
  countingSince?: string | null;
  /** The time zone in words, "India Standard Time (UTC+5:30)", for the line under the chart. */
  zoneLabel?: string;
  /** Where the time zone is changed, for people who may change it. */
  settingsHref?: string;
  /** Set while comparing with the previous period: its points, drawn behind this period's line, and its words ("Nov 3 – Nov 9"). */
  compare?: { series: Point[]; label: string } | null;
  /** The share button for the chart card (components/share), beside the view switch. */
  share?: ReactNode;
  /** The other groupings this period offers (Days, Weeks, Months), each a link; the switch shows when there are two or more. */
  intervals?: { key: Interval; href: string }[];
}) {
  const [metric, setMetric] = useState<Metric>("visitors");
  const [view, setView] = useState<"chart" | "table" | "all">("chart");
  const bounce = bounceRate(engagement);
  const count = (n: number, format: (n: number) => string): ReactNode => <CountUp value={n} format={format} />;
  const ghost = compare ? alignSeries(series, compare.series) : undefined;
  const times = axis && axis.length >= series.length ? axis : series.map((p) => p.t);
  // A period that starts midweek (or mid-month) makes its first week or month a short one.
  const first = series[0] ? Date.parse(series[0].t) : NaN;
  const partFirst = (interval === "week" || interval === "month") && series.length > 1 && bucketStart(first, interval, timeZone) !== first;
  const titleAt = (i: number) =>
    i === 0 && partFirst && (interval === "week" || interval === "month")
      ? partBucketTitle(series[0]!.t, new Date(bucketEnd(first, interval, timeZone)).toISOString(), interval, timeZone)
      : bucketTitle(series[i]!.t, interval, timeZone);
  // While comparing, every figure also shows what it was in the previous period.
  const was = (text: string | null) => (compare ? text : null);
  const previousBounce = bounceRate(previousEngagement);
  return (
    <section className="card overflow-hidden">
      <KpiStrip columns={4}>
        {METRICS.map((m) => (
          <Kpi
            variant="cell"
            key={m.key}
            label={m.label}
            icon={m.icon}
            value={count(summary[m.key], formatCount)}
            change={percentChange(summary[m.key], previous[m.key])}
            before={was(formatCount(previous[m.key]))}
            onSelect={() => setMetric(m.key)}
            active={metric === m.key}
            hint={`Show ${m.label.toLowerCase()} in the chart`}
          />
        ))}
        <Kpi
          variant="cell"
          label="Bounce rate"
          icon={<BounceIcon />}
          hint="Sessions with one page view and no custom event, divided by all sessions."
          value={bounce === null ? "–" : count(Math.round(bounce * 10_000), (n) => formatRate(n / 10_000))}
          change={rateChange(bounce, previousBounce)}
          before={was(previousBounce === null ? null : formatRate(previousBounce))}
          lowerIsBetter
        />
        <Kpi
          variant="cell"
          label="Visit duration"
          icon={<ClockIcon />}
          hint="Median time between the first and last event of a session, for sessions with at least two events."
          value={engagement.medianDurationSeconds === null ? "–" : count(Math.round(engagement.medianDurationSeconds), formatDuration)}
          change={previousEngagement.medianDurationSeconds === null || engagement.medianDurationSeconds === null ? null : percentChange(engagement.medianDurationSeconds, previousEngagement.medianDurationSeconds)}
          before={was(previousEngagement.medianDurationSeconds === null ? null : formatDuration(Math.round(previousEngagement.medianDurationSeconds)))}
        />
      </KpiStrip>
      {revenue && (
        <KpiStrip columns={3} stack>
          <Kpi variant="cell" label="Revenue" icon={<CoinIcon />} hint="Purchases minus refunds, in the currency with the most sales." value={formatMoney(revenue.netCents, revenue.currency)} change={revenue.netChange} before={was(revenue.previousNetCents === null ? null : formatMoney(revenue.previousNetCents, revenue.currency))} />
          <Kpi variant="cell" label="Purchase rate" icon={<TargetIcon />} hint="Paying customers divided by unique visitors in the period." value={formatRate(revenue.purchaseRate)} change={revenue.purchaseRateChange} before={was(formatRate(revenue.previousPurchaseRate))} />
          <Kpi variant="cell" label="Revenue / visitor" icon={<CardIcon />} hint="Net revenue divided by unique visitors in the period." value={formatMoney(revenue.perVisitorCents, revenue.currency)} change={revenue.perVisitorChange} before={was(revenue.previousPerVisitorCents === null ? null : formatMoney(revenue.previousPerVisitorCents, revenue.currency))} />
        </KpiStrip>
      )}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-5">
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-muted">
            <span className="inline-flex items-center gap-2">
              <span aria-hidden className="size-2 rounded-full bg-accent" />
              {METRICS.find((m) => m.key === metric)!.label}
            </span>
            {compare && (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden className="h-0 w-3 border-t-[1.5px] border-dashed border-muted" />
                Previous period · {compare.label}
              </span>
            )}
            {chartRevenue && (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden className="size-2 rounded-[3px] bg-[var(--tone-green)] opacity-60" />
                Revenue{chartRevenue.partial ? " (latest purchases)" : ""}
              </span>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
          {intervals.length > 1 && (
            <Segmented label="Group the chart by" items={intervals.map((i) => ({ key: i.key, label: INTERVAL_LABELS[i.key], href: i.href }))} value={interval} />
          )}
          <Segmented
            label="Chart view"
            items={[
              { key: "chart", label: "Chart" },
              { key: "table", label: "Table" },
              { key: "all", label: "All metrics" },
            ]}
            value={view}
            onChange={(k) => setView(k as typeof view)}
          />
          {share}
          </div>
        </div>
      <div className="px-3 pb-2 pt-3 sm:px-4">
        {view === "table" ? (
          <SeriesTable series={series} interval={interval} title={titleAt} />
        ) : view === "all" ? (
          <AllMetrics series={series} summary={summary} previous={previous} interval={interval} timeZone={timeZone} />
        ) : (
          <LineChart
            series={series}
            metric={metric}
            label={(i) => axisLabel(times, i, interval, timeZone)}
            title={titleAt}
            slots={times.length}
            partialFirst={partFirst}
            labelAnchor={dayStart(times, interval, timeZone)}
            inProgress={inProgress}
            notCounted={countingSince ? notCountedPoints(series.map((p) => p.t), series.map((p) => p.visitors + p.pageviews), new Date(countingSince), interval, timeZone) : 0}
            markers={noteMarkers(series, notes.map((n) => ({ ...n, siteId, createdAt: new Date(0) })), timeZone, interval)}
            revenue={chartRevenue}
            remoteIcons={remoteIcons}
            compare={ghost}
            compareTitle={(i) => {
              const p = ghost?.[i];
              return p ? bucketTitle(p.t, interval, timeZone) : "Previous period";
            }}
          />
        )}
      </div>
      <ChartNotes siteId={siteId} notes={notes} canEdit={canEditNotes} today={today} />
      <ZoneFootnote zone={zoneLabel ?? "the site's time zone"} settingsHref={settingsHref} />
    </section>
  );
}

function rateChange(current: number | null, previous: number | null): number | null {
  return current === null || previous === null ? null : percentChange(current, previous);
}

const COLUMN: Record<Interval, string> = { hour: "Hour", day: "Day", week: "Week", month: "Month" };

function SeriesTable({ series, interval, title }: { series: Point[]; interval: Interval; title: (i: number) => string }) {
  return (
    <div className="max-h-72 overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface-1 text-xs text-muted">
          <tr>
            <th className="py-1.5 text-left font-medium">{COLUMN[interval]}</th>
            <th className="py-1.5 text-right font-medium">Visitors</th>
            <th className="py-1.5 text-right font-medium">Pageviews</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {series.map((p, i) => (
            <tr key={p.t} className="row-hover border-t border-line">
              <td className="py-1.5">{title(i)}</td>
              <td className="py-1.5 text-right">{formatCount(p.visitors)}</td>
              <td className="py-1.5 text-right">{formatCount(p.pageviews)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
