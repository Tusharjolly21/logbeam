"use client";

import { useEffect, useRef, useState } from "react";
import { AllMetrics } from "./all-metrics";
import { ChartNotes, type NoteView } from "./chart-notes";
import { Kpi } from "./kpi";
import { noteMarkers, type NoteMarker } from "@/lib/notes/markers";
import { bucketLabel, bucketTitle, formatCount, formatDuration, formatMoney, formatRate, niceTicks, percentChange } from "@/lib/format";
import type { RevenueKpis } from "@/lib/revenue/kpis";
import { bounceRate, type Engagement } from "@/lib/stats/sessions";
import type { Point, Summary } from "@/lib/stats/types";

type Metric = "visitors" | "pageviews";
const METRICS: { key: Metric; label: string }[] = [
  { key: "visitors", label: "Unique visitors" },
  { key: "pageviews", label: "Pageviews" },
];

const HEIGHT = 260;
const PAD = { top: 12, right: 16, bottom: 28, left: 44 };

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

  return (
    <section className="rounded-xl border border-line bg-surface-1">
      <div className="flex flex-wrap border-b border-line">
        {METRICS.map((m) => {
          const active = metric === m.key;
          return (
            <button
              key={m.key}
              aria-pressed={active}
              onClick={() => setMetric(m.key)}
              className={`relative min-w-40 px-5 py-4 text-left ${active ? "" : "opacity-70 hover:opacity-100"}`}
            >
              <Kpi label={m.label} value={formatCount(summary[m.key])} change={percentChange(summary[m.key], previous[m.key])} />
              {active && <span className="absolute inset-x-5 bottom-0 h-0.5 rounded-full bg-accent" />}
            </button>
          );
        })}
        <div className="min-w-40 px-5 py-4">
          <Kpi
            label="Bounce rate"
            hint="Sessions with one page view and no custom event, divided by all sessions."
            value={formatRate(bounceRate(engagement))}
            change={rateChange(bounceRate(engagement), bounceRate(previousEngagement))}
            lowerIsBetter
          />
        </div>
        <div className="min-w-40 px-5 py-4">
          <Kpi
            label="Visit duration"
            hint="Median time between the first and last event of a session, for sessions with at least two events."
            value={formatDuration(engagement.medianDurationSeconds)}
            change={previousEngagement.medianDurationSeconds === null || engagement.medianDurationSeconds === null ? null : percentChange(engagement.medianDurationSeconds, previousEngagement.medianDurationSeconds)}
          />
        </div>
        {revenue && (
          <>
            <div className="min-w-40 px-5 py-4">
              <Kpi
                label="Revenue"
                hint="Purchases minus refunds, in the currency with the most sales."
                value={formatMoney(revenue.netCents, revenue.currency)}
                change={revenue.netChange}
              />
            </div>
            <div className="min-w-40 px-5 py-4">
              <Kpi
                label="Revenue / visitor"
                hint="Net revenue divided by unique visitors in the period."
                value={formatMoney(revenue.perVisitorCents, revenue.currency)}
                change={revenue.perVisitorChange}
              />
            </div>
          </>
        )}
        <div className="ml-auto flex items-center px-4">
          <div role="group" aria-label="Chart view" className="flex rounded-md border border-line p-0.5 text-xs">
            {(
              [
                ["chart", "Chart"],
                ["table", "Table"],
                ["all", "All metrics"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={view === key}
                onClick={() => setView(key)}
                className={`rounded px-2 py-1 ${view === key ? "bg-accent/10 font-medium text-accent" : "text-muted hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="p-4">
        {view === "table" ? (
          <SeriesTable series={series} interval={interval} />
        ) : view === "all" ? (
          <AllMetrics series={series} summary={summary} previous={previous} interval={interval} />
        ) : (
          <LineChart series={series} metric={metric} interval={interval} markers={noteMarkers(series, notes.map((n) => ({ ...n, siteId, createdAt: new Date(0) })))} />
        )}
      </div>
      <ChartNotes siteId={siteId} notes={notes} canEdit={canEditNotes} today={today} />
      <p className="px-5 pb-3 pt-3 text-xs text-muted">Change compares with the previous period, up to the same point in time. Times are UTC.</p>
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

  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const area = n ? `${line}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : "";

  // About 6-8 x labels regardless of bucket count.
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 90))));

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = n <= 1 ? 0 : Math.round((px / rect.width) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  }

  const hp = hover !== null ? series[hover] : undefined;
  const tipLeft = hover !== null ? Math.min(Math.max(x(hover), 90), width - 90) : 0;

  return (
    <div ref={wrap} className="relative">
      <svg width={width} height={HEIGHT} role="img" aria-label={`${metric === "visitors" ? "Unique visitors" : "Pageviews"} over time`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-secondary)" className="tabular">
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
        <path d={area} fill="var(--accent-wash)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {n === 1 && <circle cx={x(0)} cy={y(values[0]!)} r={4} fill="var(--accent)" stroke="var(--surface-1)" strokeWidth={2} />}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--text-secondary)" strokeWidth={1} opacity={0.5} />
            <circle cx={x(hover)} cy={y(values[hover]!)} r={5} fill="var(--accent)" stroke="var(--surface-1)" strokeWidth={2} />
          </g>
        )}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={plotW}
          height={plotH}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
        {markers.map((m) => (
          <g key={m.index}>
            <line x1={x(m.index)} x2={x(m.index)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--accent)" strokeWidth={1} strokeDasharray="3 3" opacity={0.45} pointerEvents="none" />
            <g tabIndex={0} role="img" aria-label={m.notes.map((n) => n.text).join("; ")}>
              <title>{m.notes.map((n) => n.text).join("\n")}</title>
              <circle cx={x(m.index)} cy={PAD.top + plotH} r={6} fill="var(--accent)" stroke="var(--surface-1)" strokeWidth={2} />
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
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md border border-line bg-surface-1 px-3 py-2 text-xs shadow-md"
          style={{ left: tipLeft }}
        >
          <div className="font-medium">{bucketTitle(hp.t, interval)}</div>
          <div className="tabular mt-1 flex justify-between gap-4">
            <span className="text-muted">Visitors</span>
            <span className={metric === "visitors" ? "font-semibold" : ""}>{formatCount(hp.visitors)}</span>
          </div>
          <div className="tabular flex justify-between gap-4">
            <span className="text-muted">Pageviews</span>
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
            <th className="py-1 text-left font-medium">{interval === "hour" ? "Hour" : "Day"}</th>
            <th className="py-1 text-right font-medium">Visitors</th>
            <th className="py-1 text-right font-medium">Pageviews</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {series.map((p) => (
            <tr key={p.t} className="border-t border-line">
              <td className="py-1">{bucketTitle(p.t, interval)}</td>
              <td className="py-1 text-right">{formatCount(p.visitors)}</td>
              <td className="py-1 text-right">{formatCount(p.pageviews)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
