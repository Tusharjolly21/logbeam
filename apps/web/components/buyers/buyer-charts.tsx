"use client";

import { formatRate } from "@/lib/format";
import { BLOCKS, blockLabel, WEEKDAYS, type Bucket } from "@/lib/revenue/insights";
import { ChartTip, TipRow, useScrub } from "../chart-tip";

/** Buyers per bucket as soft bars with every label under them. Hover, tap or arrow through a bar to read it. */
export function BuyerBars({ buckets, total, label }: { buckets: readonly Bucket[]; total: number; label: string }) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const { index, bind, left } = useScrub(buckets.length);
  const picked = index === null ? null : buckets[index]!;
  return (
    <div className="mt-4">
      <div {...bind} className="scrub-area flex h-24 items-end gap-1.5" role="group" aria-label={`${label}. Use the arrow keys to read each bar.`}>
        {buckets.map((b, i) => (
          <div key={b.label} className="flex h-full min-w-0 flex-1 items-end">
            <div
              className={`w-full rounded-[5px] transition-opacity duration-150 ${index !== null && index !== i ? "opacity-40" : ""}`}
              style={{ height: `${b.count ? Math.max(6, (b.count / max) * 100) : 3}%`, background: b.count ? "color-mix(in srgb, var(--tone-green) 55%, transparent)" : "var(--border)" }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 text-[11px] text-muted">
        {buckets.map((b) => (
          <span key={b.label} className="min-w-0 flex-1 truncate text-center">
            {b.label}
          </span>
        ))}
      </div>
      <ChartTip anchor={bind.ref} at={index === null ? null : left(index)}>
        {picked && (
          <>
            <div className="font-medium text-ink">{picked.label}</div>
            <TipRow label="Buyers" value={picked.count} dot="var(--tone-green)" strong />
            <TipRow label="Of all buyers" value={formatRate(total > 0 ? picked.count / total : 0)} />
          </>
        )}
      </ChartTip>
    </div>
  );
}


/** Purchases by weekday and 3-hour block. Hover, tap or arrow along a weekday to read its blocks. */
export function PurchaseTimes({ times }: { times: number[][] }) {
  const max = Math.max(1, ...times.flat());
  // Scrub over the 56 cells in reading order: weekday by weekday, each top to bottom.
  const cells = times.flatMap((row, w) => row.map((n, b) => ({ w, b, n })));
  const { index, bind } = useScrub(cells.length);
  const picked = index === null ? null : cells[index]!;
  return (
    <div className="mt-4">
      <div className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] gap-1 text-[11px] text-muted">
        <span />
        {WEEKDAYS.map((d) => (
          <span key={d} className="text-center">
            {d}
          </span>
        ))}
      </div>
      <div className="relative mt-1 grid grid-cols-[2.75rem_minmax(0,1fr)] gap-1">
        <div className="grid grid-rows-8 gap-1 text-[11px] text-muted">
          {BLOCKS.map((b, i) => (
            <span key={b} className="flex items-center">
              {i % 2 === 0 ? b : ""}
            </span>
          ))}
        </div>
        <div
          {...bind}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const w = Math.min(6, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * 7)));
            const b = Math.min(7, Math.max(0, Math.floor(((e.clientY - box.top) / box.height) * 8)));
            bind.onPointerMove({ ...e, clientX: box.left + ((w * 8 + b + 0.5) / cells.length) * box.width } as typeof e);
          }}
          className="scrub-area grid grid-flow-col grid-cols-7 grid-rows-8 gap-1"
          role="group"
          aria-label="Purchases by weekday and time of day. Use the arrow keys to read each block."
        >
          {cells.map((c, i) => (
            <span
              key={i}
              className={`h-5 rounded-[5px] transition-shadow ${index === i ? "shadow-[0_0_0_1.5px_var(--tone-green)]" : ""}`}
              style={{ background: c.n ? `color-mix(in srgb, var(--tone-green) ${Math.round(18 + (c.n / max) * 70)}%, transparent)` : "var(--grid)" }}
            />
          ))}
        </div>
        <ChartTip anchor={bind.ref} at={picked ? (picked.w + 0.5) / 7 : null}>
          {picked && (
            <>
              <div className="font-medium text-ink">
                {WEEKDAYS[picked.w]} · {blockLabel(picked.b)}
              </div>
              <TipRow label="Purchases" value={picked.n} dot="var(--tone-green)" strong />
            </>
          )}
        </ChartTip>
      </div>
    </div>
  );
}
