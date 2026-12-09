"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { bucketLabel, bucketTitle, formatCount } from "@/lib/format";
import type { Interval } from "@/lib/range";
import { RATING } from "@/lib/vitals/style";
import { ChartTip, TipRow, useScrub } from "./chart-tip";
import { formatVital, rate, VITAL_METRICS, VITAL_NAMES, VITAL_THRESHOLDS, type VitalMetric, type VitalScore, type VitalsPoint } from "@/lib/stats/vitals";

const SPRING = { type: "spring", stiffness: 420, damping: 36, mass: 0.8 } as const;

/** Good, needs work and poor shares of page loads as one bar. */
export function RatingBar({ score, className = "h-1.5" }: { score: VitalScore; className?: string }) {
  const reduce = useReducedMotion();
  if (score.samples === 0) return <div className={`${className} rounded-full bg-line`} />;
  return (
    <div className={`flex overflow-hidden rounded-full bg-line ${className}`} role="img" aria-label={`${Math.round((score.good / score.samples) * 100)}% good, ${Math.round((score.poor / score.samples) * 100)}% poor`}>
      {(["good", "needs", "poor"] as const).map((r, i) => (
        <motion.span
          key={r}
          className={`${RATING[r].bg} h-full`}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${(score[r] / score.samples) * 100}%` }}
          transition={reduce ? { duration: 0 } : { ...SPRING, delay: i * 0.05 }}
        />
      ))}
    </div>
  );
}

/**
 * The five vitals as one strip of figures (each links to itself as the chart's metric) and the chosen metric's p75
 * per day or hour, as bars coloured by rating against dashed lines at Google's thresholds.
 */
export function VitalsOverview({
  summary,
  metric,
  series,
  hrefFor,
  interval,
  timeZone,
}: {
  summary: Record<VitalMetric, VitalScore>;
  metric: VitalMetric;
  series: VitalsPoint[];
  hrefFor: Record<VitalMetric, string>;
  interval: Interval;
  timeZone: string;
}) {
  const reduce = useReducedMotion();
  const [good, poor] = VITAL_THRESHOLDS[metric];
  const top = Math.max(poor * 1.15, ...series.map((p) => (p.p75 ?? 0) * 1.08));
  const y = (v: number) => `${Math.min(100, (v / top) * 100)}%`;
  const labelEvery = Math.max(1, Math.ceil(series.length / 8));
  const { index, bind, left } = useScrub<HTMLOListElement>(series.length);
  const picked = index === null ? null : series[index]!;
  const pickedRating = picked?.p75 == null ? null : rate(metric, picked.p75);
  return (
    <section className="card overflow-hidden">
      <div className="grid grid-cols-2 gap-px border-b border-line bg-[var(--border)] sm:grid-cols-3 lg:grid-cols-5">
        {VITAL_METRICS.map((m) => {
          const s = summary[m];
          const r = s.p75 === null ? null : rate(m, s.p75);
          const active = m === metric;
          return (
            <Link
              key={m}
              href={hrefFor[m]}
              scroll={false}
              aria-current={active ? "true" : undefined}
              title={`${VITAL_NAMES[m].long}: ${VITAL_NAMES[m].about}`}
              className={`relative flex min-w-0 flex-col px-4 py-4 transition-colors sm:px-5 ${active ? "bg-surface-2" : "bg-surface-1 hover:bg-surface-2"}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-medium text-muted">
                  {VITAL_NAMES[m].plain} <span className="opacity-70">· {VITAL_NAMES[m].short}</span>
                </span>
                {r && (
                  <span className={`inline-flex items-center gap-1 text-[0.7rem] font-medium ${RATING[r].text}`}>
                    <span aria-hidden className={`size-1.5 rounded-full ${RATING[r].bg}`} />
                    {RATING[r].label}
                  </span>
                )}
              </span>
              <span className="tabular mt-2.5 text-[1.5rem] font-medium leading-none tracking-[-0.02em] text-ink">{formatVital(m, s.p75)}</span>
              <RatingBar score={s} className="mt-3 h-1" />
              <span className="mt-1.5 truncate text-[0.7rem] text-muted">{formatCount(s.samples)} page loads</span>
              {active && <motion.span layoutId="vital-active" aria-hidden className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-accent" transition={reduce ? { duration: 0 } : SPRING} />}
            </Link>
          );
        })}
      </div>

      <div className="p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {VITAL_NAMES[metric].plain} <span className="font-normal text-muted">· {VITAL_NAMES[metric].long}</span>
            </h2>
            <p className="text-xs text-muted">{VITAL_NAMES[metric].about} Each bar is what 3 in 4 visits beat that day.</p>
          </div>
          <div className="relative mt-5 h-56">
            {(
              [
                [good, "good", `Good ≤ ${formatVital(metric, good)}`],
                [poor, "poor", `Poor > ${formatVital(metric, poor)}`],
              ] as const
            ).map(([v, r, label]) => (
              <div key={r} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed" style={{ bottom: y(v), borderColor: `color-mix(in srgb, var(--${r === "good" ? "good" : "critical"}) 55%, transparent)` }}>
                <span className={`absolute right-0 -translate-y-full pb-0.5 text-[0.68rem] font-medium ${RATING[r].text}`}>{label}</span>
              </div>
            ))}
            <ol {...bind} className="scrub-area relative flex h-full items-end gap-[3px]" aria-label={`${VITAL_NAMES[metric].plain} per ${interval}. Use the arrow keys to read each ${interval}.`}>
              {series.map((p, i) => {
                const r = p.p75 === null ? null : rate(metric, p.p75);
                return (
                  <li key={p.t} className="relative flex h-full flex-1 items-end">
                    {r ? (
                      <motion.span
                        className={`mx-auto w-full max-w-10 rounded-t-[4px] ${RATING[r].bg} transition-opacity duration-150 ${index === i ? "opacity-95" : index === null ? "opacity-55" : "opacity-30"}`}
                        initial={reduce ? false : { height: 0 }}
                        animate={{ height: y(p.p75!) }}
                        transition={reduce ? { duration: 0 } : { ...SPRING, delay: Math.min(i, 30) * 0.012 }}
                      />
                    ) : (
                      <span className="h-[3px] w-full rounded-full bg-line" />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          <ChartTip anchor={bind.ref} at={index === null ? null : left(index)}>
            {picked && (
              <>
                <div className="font-medium text-ink">{bucketTitle(picked.t, interval, timeZone)}</div>
                {picked.p75 === null || !pickedRating ? (
                  <div className="mt-1 text-muted">No page loads measured</div>
                ) : (
                  <>
                    <TipRow label={VITAL_NAMES[metric].plain} value={formatVital(metric, picked.p75)} dot={`var(--${pickedRating === "good" ? "good" : pickedRating === "poor" ? "critical" : "warning"})`} strong />
                    <TipRow label="Rating" value={RATING[pickedRating].label} />
                    <TipRow label="Page loads" value={formatCount(picked.samples)} />
                  </>
                )}
              </>
            )}
          </ChartTip>
          <div className="mt-2 flex gap-[3px] text-[0.68rem] text-muted">
            {series.map((p, i) => (
              <span key={p.t} className="flex-1 overflow-visible whitespace-nowrap text-center">
                {i % labelEvery === 0 ? bucketLabel(p.t, interval, timeZone) : ""}
              </span>
            ))}
          </div>
      </div>
    </section>
  );
}
