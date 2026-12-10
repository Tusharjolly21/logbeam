"use client";

import { formatMoney } from "@/lib/format";
import type { RevenueBucket } from "@/lib/revenue/chart";
import { Avatar } from "./avatar";
import { dimensionMark } from "./dimension-mark";

/** Share of the plot's height the tallest revenue bar takes, so bars stay under most of the line. */
export const BAR_SHARE = 0.4;

export interface BarGeometry {
  x: (i: number) => number;
  /** Bottom of the plot (value 0). */
  base: number;
  plotHeight: number;
  /** Width of one bucket's slot along the x axis. */
  slot: number;
}

const barHeight = (cents: number, max: number, g: BarGeometry) => (max > 0 ? Math.max(cents > 0 ? 2 : 0, (cents / max) * g.plotHeight * BAR_SHARE) : 0);
const barWidth = (g: BarGeometry) => Math.max(3, Math.min(18, g.slot * 0.55));

/** Revenue per bucket as soft green bars on their own scale, behind the line. */
export function RevenueBars({ buckets, geometry: g }: { buckets: readonly RevenueBucket[]; geometry: BarGeometry }) {
  const max = Math.max(0, ...buckets.map((b) => b.cents));
  const w = barWidth(g);
  return (
    <g aria-hidden pointerEvents="none">
      {buckets.map((b, i) => {
        const h = barHeight(b.cents, max, g);
        return h > 0 ? <rect key={i} x={g.x(i) - w / 2} y={g.base - h} width={w} height={h} rx={Math.min(4, w / 2)} fill="var(--tone-green)" fillOpacity={0.28} /> : null;
      })}
    </g>
  );
}

/**
 * Where each bucket's buyers came from: the source of its biggest purchase as one small logo on top
 * of its bar, with a count when there were more, so "the X post brought customers on Dec 1" reads
 * straight off the chart. The hover card lists them.
 */
export function PurchaseMarks({ buckets, geometry: g, remoteIcons }: { buckets: readonly RevenueBucket[]; geometry: BarGeometry; remoteIcons: boolean }) {
  const max = Math.max(0, ...buckets.map((b) => b.cents));
  // Marks need room: on a dense chart (many hours or days) only the bars are drawn.
  if (g.slot < 22) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {buckets.map((b, i) => {
        if (b.purchases.length === 0) return null;
        const top = g.base - barHeight(b.cents, max, g);
        const more = b.purchases.length - 1;
        return (
          <div key={i} className="absolute -translate-x-1/2 -translate-y-full pb-1" style={{ left: g.x(i), top }}>
            <span className="relative flex size-[22px] items-center justify-center rounded-full bg-surface-1 shadow-[0_0_0_1px_var(--border)] [&_img]:!size-[14px] [&_svg]:!size-[14px]">
              {dimensionMark("source", b.purchases[0]!.cameFrom, { remote: remoteIcons })}
              {more > 0 && (
                <span className="tabular absolute -right-2 -top-1.5 min-w-4 rounded-full bg-surface-1 px-1 text-center text-[9px] font-semibold leading-[14px] text-muted shadow-[0_0_0_1px_var(--border)]">+{more}</span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** The revenue part of the chart's hover card: the bucket's total and its biggest purchases. */
export function RevenueTip({ bucket, currency, sourceLabel }: { bucket: RevenueBucket; currency: string; sourceLabel: (key: string) => string }) {
  return (
    <div className="mt-2 border-t border-line pt-2">
      <div className="tabular flex items-center justify-between gap-6">
        <span className="flex items-center gap-1.5 text-muted">
          <span className="size-1.5 rounded-full bg-[var(--tone-green)]" aria-hidden />
          Revenue
        </span>
        <span className="font-semibold">{formatMoney(bucket.cents, currency)}</span>
      </div>
      {bucket.purchases.slice(0, 3).map((p, k) => (
        <div key={k} className="tabular mt-1 flex items-center justify-between gap-6">
          <span className="flex min-w-0 items-center gap-1.5 text-muted">
            <Avatar seed={p.customer} size={16} />
            <span className="truncate">from {sourceLabel(p.cameFrom)}</span>
          </span>
          <span>{formatMoney(p.amountCents, currency)}</span>
        </div>
      ))}
      {bucket.purchases.length > 3 && <div className="mt-1 text-muted">and {bucket.purchases.length - 3} more</div>}
    </div>
  );
}
