"use client";

import { useState } from "react";
import { PURPOSE_LABELS, PURPOSES, type CrawlerPoint, type Purpose } from "@/lib/crawlers/types";
import { bucketLabel, bucketTitle, formatCount, niceTicks } from "@/lib/format";
import type { Interval } from "@/lib/range";

/** One colour per purpose, from the shared tone palette, so they read the same in light and dark. */
export const PURPOSE_COLORS: Record<Purpose, string> = {
  fetch: "var(--tone-blue)",
  indexing: "var(--tone-teal)",
  training: "var(--tone-purple)",
  general: "var(--tone-orange)",
};

const WIDTH = 800;
const HEIGHT = 240;
const PAD = { top: 12, right: 8, bottom: 26, left: 40 };

const total = (p: CrawlerPoint) => PURPOSES.reduce((n, k) => n + p.counts[k], 0);

/** Requests per bucket as stacked bars, one segment per purpose. Hover or focus a bar for its numbers. */
export function CrawlerChart({ series, interval, purposes, timeZone = "UTC" }: { series: CrawlerPoint[]; interval: Interval; purposes: readonly Purpose[]; timeZone?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...series.map(total));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(1, series.length);
  const barW = Math.max(1, Math.min(28, slot * 0.7));
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  // About six labels along the bottom, whatever the number of bars.
  const every = Math.max(1, Math.ceil(series.length / 6));
  const active = hover === null ? null : series[hover];

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img" aria-label="AI crawler requests over time, by purpose" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-line" strokeDasharray={t === 0 ? undefined : "2 4"} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="tabular fill-muted text-[11px]">
              {formatCount(t)}
            </text>
          </g>
        ))}
        {series.map((p, i) => {
          const x = PAD.left + i * slot + (slot - barW) / 2;
          let base = 0;
          return (
            <g
              key={p.t}
              tabIndex={0}
              aria-label={`${bucketTitle(p.t, interval, timeZone)}: ${formatCount(total(p))} requests`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="outline-none"
            >
              <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={innerH} fill={hover === i ? "var(--accent-wash)" : "transparent"} rx={4} />
              {purposes.map((k) => {
                const v = p.counts[k];
                if (v === 0) return null;
                const y0 = y(base + v);
                const h = y(base) - y0;
                base += v;
                return <rect key={k} x={x} y={y0} width={barW} height={Math.max(1, h)} fill={PURPOSE_COLORS[k]} rx={Math.min(3, barW / 3)} />;
              })}
              {i % every === 0 && (
                <text x={PAD.left + i * slot + slot / 2} y={HEIGHT - 8} textAnchor="middle" className="fill-muted text-[11px]">
                  {bucketLabel(p.t, interval, timeZone)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {active && hover !== null && (
        <div
          role="status"
          className="pointer-events-none absolute top-2 z-10 min-w-44 rounded-xl border border-line bg-surface-1 px-3 py-2 text-xs shadow-lg"
          style={{ left: `${Math.min(70, Math.max(0, ((PAD.left + hover * slot) / WIDTH) * 100))}%` }}
        >
          <p className="font-medium">{bucketTitle(active.t, interval, timeZone)}</p>
          <ul className="mt-1.5 space-y-1">
            {purposes.map((k) => (
              <li key={k} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-muted">
                  <span aria-hidden className="size-2 rounded-full" style={{ background: PURPOSE_COLORS[k] }} />
                  {PURPOSE_LABELS[k]}
                </span>
                <span className="tabular font-medium">{formatCount(active.counts[k])}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legend">
        {purposes.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: PURPOSE_COLORS[k] }} />
            {PURPOSE_LABELS[k]}
          </li>
        ))}
      </ul>
    </div>
  );
}
