"use client";

import { bucketLabel, bucketTitle, formatCount } from "@/lib/format";
import type { Interval } from "@/lib/range";
import type { EventDetail } from "@/lib/stats/types";
import { ChartTip, TipRow, useScrub } from "./chart-tip";

/** Events per bucket as small bars, with the first and last bucket labelled. Hover, tap or arrow through a bar to read its count. */
export function MiniBars({ series, interval, timeZone }: { series: EventDetail["series"]; interval: Interval; timeZone: string }) {
  const max = Math.max(1, ...series.map((p) => p.events));
  const { index, bind, left } = useScrub(series.length);
  const picked = index === null ? null : series[index]!;
  return (
    <div className="mt-3">
      <div {...bind} className="scrub-area flex h-20 items-end gap-[2px]" role="group" aria-label={`Events per ${interval}. Use the arrow keys to read each ${interval}.`}>
        {series.map((p, i) => (
          <div key={p.t} className="flex h-full min-w-0 flex-1 items-end">
            <div className={`w-full rounded-sm transition-opacity duration-150 ${index !== null && index !== i ? "opacity-35" : ""}`} style={{ height: `${p.events ? Math.max(4, (p.events / max) * 100) : 2}%`, background: p.events ? "var(--tone-green)" : "var(--border)" }} />
          </div>
        ))}
      </div>
      <ChartTip anchor={bind.ref} at={index === null ? null : left(index)}>
        {picked && (
          <>
            <div className="font-medium text-ink">{bucketTitle(picked.t, interval, timeZone)}</div>
            <TipRow label="Events" value={formatCount(picked.events)} dot="var(--tone-green)" strong />
          </>
        )}
      </ChartTip>
      {series.length > 1 && (
        <div className="mt-1 flex justify-between text-[11px] text-muted">
          <span>{bucketLabel(series[0]!.t, interval, timeZone)}</span>
          <span>{bucketLabel(series.at(-1)!.t, interval, timeZone)}</span>
        </div>
      )}
    </div>
  );
}
