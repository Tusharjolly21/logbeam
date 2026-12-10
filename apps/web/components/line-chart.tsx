"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import { areaPath, smoothPath } from "@/lib/chart";
import { formatCount, niceTicks } from "@/lib/format";
import type { NoteMarker } from "@/lib/notes/markers";
import type { ChartRevenue } from "@/lib/revenue/chart";
import { PurchaseMarks, RevenueBars, RevenueTip, type BarGeometry } from "./revenue-layer";

export type ChartMetric = "visitors" | "pageviews";
export interface ChartPoint {
  visitors: number;
  pageviews: number;
}

const PAD = { top: 16, right: 20, bottom: 30, left: 44 };

/**
 * The overview line chart: dashed grid, blue line with a soft fill, dots that pop in behind the
 * line, a hover dot that springs between points, and chart-note markers. A new metric or point
 * count redraws the line. Used by the dashboard and, with sample data, by the landing page.
 */
export function LineChart({
  series,
  metric,
  label,
  title,
  markers = [],
  height = 300,
  description = "",
  names = { visitors: "Visitors", pageviews: "Pageviews" },
  revenue = null,
  remoteIcons = false,
  sourceLabel = (key) => key || "direct",
  compare,
  compareTitle,
  slots,
  inProgress = false,
  partialFirst = false,
  labelAnchor = 0,
  notCounted = 0,
}: {
  series: readonly ChartPoint[];
  metric: ChartMetric;
  /** Axis label of point i ("Dec 3", "2 PM"). */
  label: (i: number) => string;
  /** Tooltip heading of point i. */
  title: (i: number) => string;
  /** Chart notes, drawn as purple markers. */
  markers?: NoteMarker[];
  height?: number;
  /** Added to the accessible name, e.g. ", sample data". */
  description?: string;
  /** Tooltip names of the two values, for charts that plot something else (a goal's visitors and conversions). */
  names?: Record<ChartMetric, string>;
  /** Revenue per bucket, drawn as green bars on their own scale with buyers' source logos on top. */
  revenue?: ChartRevenue | null;
  /** Lets purchase marks fall back to fetched favicons for sources with no bundled logo. */
  remoteIcons?: boolean;
  /** How a buyer's source reads in the hover card. */
  sourceLabel?: (key: string) => string;
  /**
   * The previous period, point i lined up with point i (null where it has none): drawn as a quiet
   * dashed line behind this one, and listed in the tooltip.
   */
  compare?: readonly (ChartPoint | null)[];
  /** Tooltip label of previous point i ("Nov 26"). */
  compareTitle?: (i: number) => string;
  /**
   * Positions on the x axis, when the period runs past the last point: "Today" at noon has 12 points on a
   * 24-hour axis, so the line stops where the day is and the rest of the day stays visibly ahead.
   * `label` is asked for every position. Defaults to the number of points.
   */
  slots?: number;
  /** The last point is still counting (this hour, today): its segment is dashed, as in Plausible. */
  inProgress?: boolean;
  /** The first point covers only part of its week or month (the period starts midweek): its segment is dashed too. */
  partialFirst?: boolean;
  /** A position whose label must show when labels are thinned out, like the midnight in "Last 24 hours". */
  labelAnchor?: number;
  /**
   * How many points at the start lie before LogBeam began counting the site: they are shaded and labelled "Not
   * counted yet", and their hover card says so, so their zeros do not read as quiet days.
   */
  notCounted?: number;
}) {
  const HEIGHT = height;
  const fillId = `chart-fill-${useId().replace(/:/g, "")}`;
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
  // The previous period up to its first gap (it only has gaps at the end, where it is shorter).
  const gap = compare ? compare.findIndex((p) => p === null) : -1;
  const before = compare ? (gap === -1 ? compare : compare.slice(0, gap)).map((p) => p![metric]) : [];
  const ticks = niceTicks(Math.max(0, ...values, ...before));
  const yMax = ticks[ticks.length - 1]!;
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const n = series.length;
  // The axis: every position of the period, of which the first n have points.
  const axis = Math.max(n, slots ?? 0);
  const x = (i: number) => PAD.left + (axis <= 1 ? plotW / 2 : (i / (axis - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;

  const points = values.map((v, i) => ({ x: x(i), y: y(v) }));
  const bars: BarGeometry = { x, base: y(0), plotHeight: plotH, slot: axis <= 1 ? plotW : plotW / (axis - 1) };
  const buckets = revenue && revenue.buckets.length === n ? revenue.buckets : null;
  const line = smoothPath(points);
  const area = areaPath(line, points, y(0));
  // A still-counting last point gets a dashed segment of its own; the solid line ends one point before it.
  const dashLast = inProgress && n >= 2;
  // Likewise a first point that holds only part of a week or month, so its lower count does not read as a dip.
  const dashFirst = partialFirst && n >= 2;
  const solidPoints = points.slice(dashFirst ? 1 : 0, dashLast ? -1 : undefined);
  const solid = dashLast || dashFirst ? (solidPoints.length >= 2 ? smoothPath(solidPoints) : "") : line;
  const tail = dashLast ? smoothPath(points.slice(-2)) : null;
  const head = dashFirst && !(dashLast && n === 2) ? smoothPath(points.slice(0, 2)) : null;
  const ghost = before.length > 1 ? smoothPath(before.map((v, i) => ({ x: x(i), y: y(v) }))) : null;

  // The "not counted yet" band runs from the left edge to halfway to the first counted point.
  const uncounted = Math.min(Math.max(0, notCounted), n);
  const bandEnd = uncounted === 0 ? 0 : uncounted < axis ? (x(uncounted - 1) + x(uncounted)) / 2 : PAD.left + plotW;

  // About 6-8 x labels regardless of bucket count.
  const labelEvery = Math.max(1, Math.ceil(axis / Math.max(2, Math.floor(plotW / 90))));

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = axis <= 1 ? 0 : Math.round((px / rect.width) * (axis - 1));
    // Past the last point there is nothing yet: the hover stays on the latest one.
    setHover(Math.min(n - 1, Math.max(0, i)));
  }

  const hp = hover !== null ? series[hover] : undefined;
  const hpBefore = hover !== null && compare ? compare[hover] ?? null : null;
  // Half the hover card's width, so it never runs off either side; revenue lines make it wider.
  const tipHalf = buckets?.[hover ?? -1]?.cents ? 150 : 96;
  const tipLeft = hover !== null ? Math.min(Math.max(x(hover), tipHalf), width - tipHalf) : 0;
  const metricLabel = names[metric];

  return (
    <div ref={wrap} className="relative">
      <svg width={width} height={HEIGHT} role="img" aria-label={`${metricLabel} over time${description}`} className="block overflow-visible">
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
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
        {Array.from({ length: axis }, (_, i) =>
          (((i - labelAnchor) % labelEvery) + labelEvery) % labelEvery === 0 ? (
            <text key={i} x={x(i)} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
              {label(i)}
            </text>
          ) : null,
        )}
        {uncounted > 0 && (
          <g pointerEvents="none" data-testid="not-counted">
            <rect x={PAD.left} y={PAD.top} width={bandEnd - PAD.left} height={plotH} rx={6} fill="var(--surface-2)" opacity={0.7} />
            {bandEnd < PAD.left + plotW && <line x1={bandEnd} x2={bandEnd} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--border-strong)" strokeWidth={1} strokeDasharray="3 4" />}
            {bandEnd - PAD.left >= 96 && (
              <text x={PAD.left + 10} y={PAD.top + 16} fontSize={11} fontWeight={500} fill="var(--text-secondary)">
                Not counted yet
              </text>
            )}
          </g>
        )}
        {buckets && <RevenueBars buckets={buckets} geometry={bars} />}
        {ghost && (
          <path
            key={`ghost-${metric}-${n}`}
            d={ghost}
            fill="none"
            stroke="var(--text-secondary)"
            strokeOpacity={0.55}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            strokeLinejoin="round"
            strokeLinecap="round"
            className="anim-fade"
            data-testid="compare-line"
          />
        )}
        {/* key: a new metric or range redraws the line, which is the one moment of motion on this page. */}
        <g key={`${metric}-${n}`}>
          <path d={area} fill={`url(#${fillId})`} className="anim-fade" />
          <path
            d={solid}
            pathLength={1}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="anim-line"
          />
          {tail && <path d={tail} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" className="anim-fade" data-testid="in-progress" />}
          {head && <path d={head} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" className="anim-fade" data-testid="part-bucket" />}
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
      {buckets && <PurchaseMarks buckets={buckets} geometry={bars} remoteIcons={remoteIcons} />}
      {hp && (
        <div
          className="card pointer-events-none absolute top-1 -translate-x-1/2 px-3.5 py-2.5 text-xs !shadow-[var(--shadow-pop)] backdrop-blur"
          style={{ left: tipLeft }}
        >
          <div className="font-medium">{title(hover!)}</div>
          {hover! < uncounted ? (
            <div className="mt-1.5 text-muted">Before LogBeam started counting this site</div>
          ) : (
            <>
              <div className="tabular mt-1.5 flex items-center justify-between gap-6">
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                  {names.visitors}
                </span>
                <span className={metric === "visitors" ? "font-semibold" : ""}>{formatCount(hp.visitors)}</span>
              </div>
              <div className="tabular mt-0.5 flex items-center justify-between gap-6">
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="size-1.5 rounded-full bg-muted/50" aria-hidden />
                  {names.pageviews}
                </span>
                <span className={metric === "pageviews" ? "font-semibold" : ""}>{formatCount(hp.pageviews)}</span>
              </div>
            </>
          )}
          {hpBefore && (
            <div className="mt-2 border-t border-line pt-2">
              <div className="text-muted">{compareTitle ? compareTitle(hover!) : "Previous period"}</div>
              <div className="tabular mt-1 flex items-center justify-between gap-6">
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="h-0 w-2.5 border-t-[1.5px] border-dashed border-muted" aria-hidden />
                  {metricLabel}
                </span>
                <span>{formatCount(hpBefore[metric])}</span>
              </div>
            </div>
          )}
          {buckets && revenue && buckets[hover!]!.cents > 0 && <RevenueTip bucket={buckets[hover!]!} currency={revenue.currency} sourceLabel={sourceLabel} />}
        </div>
      )}
    </div>
  );
}
