"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { areaPath, smoothPath } from "@/lib/chart";
import { bucketLabel, bucketTitle, formatCount, formatDuration, formatMoney, formatRate, niceTicks, percentChange } from "@/lib/format";
import { noteMarkers, type NoteMarker } from "@/lib/notes/markers";
import type { RevenueKpis } from "@/lib/revenue/kpis";
import { bounceRate, type Engagement } from "@/lib/stats/sessions";
import type { Point, Summary } from "@/lib/stats/types";
import { AllMetrics } from "./all-metrics";
import { ChartNotes, type NoteView } from "./chart-notes";
import { CountUp } from "./count-up";
import { Kpi } from "./kpi";
import { Segmented } from "./segmented";

type Metric = "visitors" | "pageviews";
const METRICS: { key: Metric; label: string }[] = [
  { key: "visitors", label: "Unique visitors" },
  { key: "pageviews", label: "Pageviews" },
];

const HEIGHT = 300;
const PAD = { top: 16, right: 20, bottom: 30, left: 44 };

export function OverviewChart({
  series,
  summary,
  previous,
  engagement,
  previousEngagement,
  revenue = null,
  interval,
  notes = [],
  siteId,
  canEditNotes = false,
  today,
}: {
  series: Point[];
  summary: Summary;
  previous: Summary;
  engagement: Engagement;
  previousEngagement: Engagement;
  /** Left out when the site has no revenue. */
  revenue?: RevenueKpis | null;
  interval: "hour" | "day";
  /** Notes inside the charted period, shown as markers and in a list under the chart. */
  notes?: NoteView[];
  siteId: string;
  canEditNotes?: boolean;
  /** Today as "YYYY-MM-DD" in UTC, the default day for a new note. */
  today: string;
}) {
  const [metric, setMetric] = useState<Metric>("visitors");
  const [view, setView] = useState<"chart" | "table" | "all">("chart");
  const bounce = bounceRate(engagement);
  const count = (n: number, format: (n: number) => string): ReactNode => <CountUp value={n} format={format} />;
  return (
    <div className="space-y-4">
      <div className={`grid grid-cols-2 gap-3 [&>*]:min-w-0 ${revenue ? "lg:grid-cols-6" : "lg:grid-cols-4"}`}>
        {METRICS.map((m) => (
          <Kpi
            key={m.key}
            label={m.label}
            value={count(summary[m.key], formatCount)}
            change={percentChange(summary[m.key], previous[m.key])}
            onSelect={() => setMetric(m.key)}
            active={metric === m.key}
            hint={`Show ${m.label.toLowerCase()} in the chart`}
          />
        ))}
        <Kpi
          label="Bounce rate"
          hint="Sessions with one page view and no custom event, divided by all sessions."
          value={bounce === null ? "–" : count(Math.round(bounce * 10_000), (n) => formatRate(n / 10_000))}
          change={rateChange(bounce, bounceRate(previousEngagement))}
          lowerIsBetter
        />
        <Kpi
          label="Visit duration"
          hint="Median time between the first and last event of a session, for sessions with at least two events."
          value={engagement.medianDurationSeconds === null ? "–" : count(Math.round(engagement.medianDurationSeconds), formatDuration)}
          change={previousEngagement.medianDurationSeconds === null || engagement.medianDurationSeconds === null ? null : percentChange(engagement.medianDurationSeconds, previousEngagement.medianDurationSeconds)}
        />
        {revenue && (
          <>
            <Kpi label="Revenue" hint="Purchases minus refunds, in the currency with the most sales." value={formatMoney(revenue.netCents, revenue.currency)} change={revenue.netChange} />
            <Kpi label="Revenue / visitor" hint="Net revenue divided by unique visitors in the period." value={formatMoney(revenue.perVisitorCents, revenue.currency)} change={revenue.perVisitorChange} />
          </>
        )}
      </div>
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-5">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-muted">
            <span aria-hidden className="size-2 rounded-full bg-accent" />
            {METRICS.find((m) => m.key === metric)!.label}
          </span>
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
        </div>
      <div className="px-3 pb-2 pt-3 sm:px-4">
        {view === "table" ? (
          <SeriesTable series={series} interval={interval} />
        ) : view === "all" ? (
          <AllMetrics series={series} summary={summary} previous={previous} interval={interval} />
        ) : (
          <LineChart series={series} metric={metric} interval={interval} markers={noteMarkers(series, notes.map((n) => ({ ...n, siteId, createdAt: new Date(0) })))} />
        )}
      </div>
      <ChartNotes siteId={siteId} notes={notes} canEdit={canEditNotes} today={today} />
      <p className="border-t border-line px-5 py-3 text-xs text-muted">Change compares with the previous period, up to the same point in time. Times are UTC.</p>
      </section>
    </div>
  );
}

function rateChange(current: number | null, previous: number | null): number | null {
  return current === null || previous === null ? null : percentChange(current, previous);
}

function LineChart({ series, metric, interval, markers }: { series: Point[]; metric: Metric; interval: "hour" | "day"; markers: NoteMarker[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<number | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const values = series.map((p) => p[metric]);
  const ticks = niceTicks(Math.max(0, ...values));
  const yMax = ticks[ticks.length - 1]!;
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const n = series.length;
  const x = (i: number) => PAD.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;

  const points = values.map((v, i) => ({ x: x(i), y: y(v) }));
  const line = smoothPath(points);
  const area = areaPath(line, points, y(0));

  // About 6-8 x labels regardless of bucket count.
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 90))));

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = n <= 1 ? 0 : Math.round((px / rect.width) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  }

  const hp = hover !== null ? series[hover] : undefined;
  const tipLeft = hover !== null ? Math.min(Math.max(x(hover), 96), width - 96) : 0;
  const label = metric === "visitors" ? "Unique visitors" : "Pageviews";

  return (
    <div ref={wrap} className="relative">
      <svg width={width} height={HEIGHT} role="img" aria-label={`${label} over time`} className="block overflow-visible">
        <defs>
          <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} strokeDasharray={t === 0 ? undefined : "3 5"} />
            <text x={PAD.left - 10} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-secondary)" className="tabular">
              {formatCount(t)}
            </text>
          </g>
        ))}
        {series.map((p, i) =>
          i % labelEvery === 0 ? (
            <text key={p.t} x={x(i)} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
              {bucketLabel(p.t, interval)}
            </text>
          ) : null,
        )}
        {/* key: a new metric or range redraws the line, which is the one moment of motion on this page. */}
        <g key={`${metric}-${n}`}>
          <path d={area} fill="url(#chart-fill)" className="anim-fade" />
          <path
            d={line}
            pathLength={1}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="anim-line"
          />
          {/* One dot per point while there are few enough to read; each pops in after the line has passed. */}
          {n > 1 &&
            n <= 40 &&
            points.map((p, i) => (
              <motion.circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={4}
                fill="var(--accent)"
                stroke="var(--surface-1)"
                strokeWidth={2}
                initial={reduce ? false : { scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 18, delay: reduce ? 0 : 0.25 + (i / n) * 0.55 }}
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
              />
            ))}
        </g>
        {n === 1 && <circle cx={x(0)} cy={y(values[0]!)} r={4.5} fill="var(--accent)" stroke="var(--surface-1)" strokeWidth={2} />}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--border-strong)" strokeWidth={1} />
            <motion.circle
              r={6}
              fill="var(--surface-1)"
              stroke="var(--accent)"
              strokeWidth={2.5}
              initial={false}
              animate={{ cx: x(hover), cy: y(values[hover]!) }}
              transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 600, damping: 36 }}
            />
          </g>
        )}
        <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        {markers.map((m) => (
          <g key={m.index}>
            <line x1={x(m.index)} x2={x(m.index)} y1={PAD.top + 8} y2={PAD.top + plotH} stroke="var(--tone-purple)" strokeWidth={1} strokeDasharray="2 3" opacity={0.7} pointerEvents="none" />
            <g tabIndex={0} role="img" aria-label={m.notes.map((n) => n.text).join("; ")}>
              <title>{m.notes.map((n) => n.text).join("\n")}</title>
              <circle cx={x(m.index)} cy={PAD.top + 6} r={6} fill="var(--tone-purple)" stroke="var(--surface-1)" strokeWidth={2} />
              {m.notes.length > 1 && (
                <text x={x(m.index)} y={PAD.top + 6} dy="0.34em" textAnchor="middle" fontSize={8} fontWeight={700} fill="white" pointerEvents="none">
                  {m.notes.length}
                </text>
              )}
            </g>
          </g>
        ))}
      </svg>
      {hp && (
        <div
          className="card pointer-events-none absolute top-1 -translate-x-1/2 px-3.5 py-2.5 text-xs !shadow-[var(--shadow-pop)] backdrop-blur"
          style={{ left: tipLeft }}
        >
          <div className="font-medium">{bucketTitle(hp.t, interval)}</div>
          <div className="tabular mt-1.5 flex items-center justify-between gap-6">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden />
              Visitors
            </span>
            <span className={metric === "visitors" ? "font-semibold" : ""}>{formatCount(hp.visitors)}</span>
          </div>
          <div className="tabular mt-0.5 flex items-center justify-between gap-6">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="size-1.5 rounded-full bg-muted/50" aria-hidden />
              Pageviews
            </span>
            <span className={metric === "pageviews" ? "font-semibold" : ""}>{formatCount(hp.pageviews)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function SeriesTable({ series, interval }: { series: Point[]; interval: "hour" | "day" }) {
  return (
    <div className="max-h-72 overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface-1 text-xs text-muted">
          <tr>
            <th className="py-1.5 text-left font-medium">{interval === "hour" ? "Hour" : "Day"}</th>
            <th className="py-1.5 text-right font-medium">Visitors</th>
            <th className="py-1.5 text-right font-medium">Pageviews</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {series.map((p) => (
            <tr key={p.t} className="row-hover border-t border-line">
              <td className="py-1.5">{bucketTitle(p.t, interval)}</td>
              <td className="py-1.5 text-right">{formatCount(p.visitors)}</td>
              <td className="py-1.5 text-right">{formatCount(p.pageviews)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
