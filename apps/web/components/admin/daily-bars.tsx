"use client";

import { ChartTip, TipRow, useScrub } from "../chart-tip";

const day = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const longDay = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * A count per day as bars, first and last day labelled. Hover, tap or arrow through a bar to read its day. `noun` is
 * what is counted, singular and plural ("sign-up", "sign-ups").
 */
export function DailyBars({
  series,
  noun,
}: {
  series: { t: string; count: number }[];
  noun: [one: string, many: string];
}) {
  const max = Math.max(1, ...series.map((p) => p.count));
  const { index, bind, left } = useScrub(series.length);
  const picked = index === null ? null : series[index]!;
  return (
    <div className="mt-4">
      <div
        {...bind}
        className="scrub-area flex h-28 items-end gap-[3px]"
        role="group"
        aria-label={`${noun[1]} per day. Use the arrow keys to read each day.`}
      >
        {series.map((p, i) => (
          <div key={p.t} className="flex h-full min-w-0 flex-1 items-end">
            <div
              className={`w-full rounded-[3px] transition-opacity duration-150 ${index !== null && index !== i ? "opacity-35" : ""}`}
              style={{
                height: `${p.count ? Math.max(6, (p.count / max) * 100) : 2}%`,
                background: p.count ? "var(--accent)" : "var(--border)",
              }}
            />
          </div>
        ))}
      </div>
      <ChartTip anchor={bind.ref} at={index === null ? null : left(index)}>
        {picked && (
          <>
            <div className="font-medium text-ink">
              {longDay.format(new Date(picked.t))}
            </div>
            <TipRow
              label={picked.count === 1 ? noun[0] : noun[1]}
              value={String(picked.count)}
              dot="var(--accent)"
              strong
            />
          </>
        )}
      </ChartTip>
      {series.length > 1 && (
        <div className="mt-1.5 flex justify-between text-[11px] text-muted">
          <span>{day.format(new Date(series[0]!.t))}</span>
          <span>Today</span>
        </div>
      )}
    </div>
  );
}
