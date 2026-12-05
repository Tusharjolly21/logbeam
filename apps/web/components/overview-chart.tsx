"use client";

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
  // Hairlines between tiles come from the 1px gap showing the line colour behind them.
  const tile = "bg-surface-1 px-5 py-4";

  return (
    <section className="card overflow-hidden">
      <div className={`grid grid-cols-2 gap-px border-b border-line bg-line ${revenue ? "lg:grid-cols-6" : "lg:grid-cols-4"}`}>
        {METRICS.map((m) => {
          const active = metric === m.key;
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={active}
              onClick={() => setMetric(m.key)}
              className={`group relative text-left transition-colors ${tile} ${active ? "!bg-[color-mix(in_srgb,var(--accent)_6%,var(--surface-1))]" : "hover:!bg-surface-2"}`}
            >
              <Kpi label={m.label} value={count(summary[m.key], formatCount)} change={percentChange(summary[m.key], previous[m.key])} />
              <span aria-hidden className={`absolute inset-x-0 top-0 h-0.5 bg-[image:var(--beam)] transition-opacity ${active ? "opacity-100" : "opacity-0 group-hover:opacity-30"}`} />
            </button>
          );
        })}
        <div className={tile}>
          <Kpi
            label="Bounce rate"
            hint="Sessions with one page view and no custom event, divided by all sessions."
            value={bounce === null ? "–" : count(Math.round(bounce * 10_000), (n) => formatRate(n / 10_000))}
            change={rateChange(bounce, bounceRate(previousEngagement))}
            lowerIsBetter
          />
        </div>
        <div className={tile}>
          <Kpi
            label="Visit duration"
            hint="Median time between the first and last event of a session, for sessions with at least two events."
            value={engagement.medianDurationSeconds === null ? "–" : count(Math.round(engagement.medianDurationSeconds), formatDuration)}
            change={previousEngagement.medianDurationSeconds === null || engagement.medianDurationSeconds === null ? null : percentChange(engagement.medianDurationSeconds, previousEngagement.medianDurationSeconds)}
          />
        </div>
        {revenue && (
          <>
            <div className={tile}>
              <Kpi
                label="Revenue"
                hint="Purchases minus refunds, in the currency with the most sales."
                value={formatMoney(revenue.netCents, revenue.currency)}
                change={revenue.netChange}
              />
            </div>
            <div className={tile}>
              <Kpi
                label="Revenue / visitor"
                hint="Net revenue divided by unique visitors in the period."
                value={formatMoney(revenue.perVisitorCents, revenue.currency)}
                change={revenue.perVisitorChange}
              />
            </div>
          </>
        )}
      </div>
      <div className="flex justify-end px-4 pt-4">
        <div role="group" aria-label="Chart view" className="segmented">
          {(
            [
              ["chart", "Chart"],
              ["table", "Table"],
              ["all", "All metrics"],
            ] as const
          ).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>
              {label}
            </button>
          ))}
        </div>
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
  );
}

function rateChange(current: number | null, previous: number | null): number | null {
  return current === null || previous === null ? null : percentChange(current, previous);
}

function LineChart({ series, metric, interval, markers }: { series: Point[]; metric: Metric; interval: "hour" | "day"; markers: NoteMarker[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<number | null>(null);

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
          <linearGradient id="chart-stroke" gradientUnits="userSpaceOnUse" x1={PAD.left} x2={width - PAD.right} y1="0" y2="0">
            <stop offset="0" stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--accent-2)" />
          </linearGradient>
          <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.26" />
            <stop offset="0.7" stopColor="var(--accent-2)" stopOpacity="0.05" />
            <stop offset="1" stopColor="var(--accent-2)" stopOpacity="0" />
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
            stroke="url(#chart-stroke)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="anim-line"
            style={{ filter: "drop-shadow(0 6px 10px color-mix(in srgb, var(--accent) 35%, transparent))" }}
          />
        </g>
        {n === 1 && <circle cx={x(0)} cy={y(values[0]!)} r={4.5} fill="var(--accent)" stroke="var(--surface-1)" strokeWidth={2} />}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--accent)" strokeWidth={1} opacity={0.35} />
            <circle cx={x(hover)} cy={y(values[hover]!)} r={9} fill="var(--accent)" opacity={0.16} />
            <circle cx={x(hover)} cy={y(values[hover]!)} r={4.5} fill="var(--surface-1)" stroke="var(--accent)" strokeWidth={2.5} />
          </g>
        )}
        <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        {markers.map((m) => (
          <g key={m.index}>
            <line x1={x(m.index)} x2={x(m.index)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--accent)" strokeWidth={1} strokeDasharray="3 3" opacity={0.45} pointerEvents="none" />
            <g tabIndex={0} role="img" aria-label={m.notes.map((n) => n.text).join("; ")}>
              <title>{m.notes.map((n) => n.text).join("\n")}</title>
              <circle cx={x(m.index)} cy={PAD.top + plotH} r={7} fill="var(--accent)" stroke="var(--surface-1)" strokeWidth={2} />
              {m.notes.length > 1 && (
                <text x={x(m.index)} y={PAD.top + plotH} dy="0.34em" textAnchor="middle" fontSize={8} fontWeight={700} fill="white" pointerEvents="none">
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
              <span className="size-1.5 rounded-full bg-accent-2" aria-hidden />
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
