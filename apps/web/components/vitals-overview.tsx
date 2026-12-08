"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { bucketLabel, bucketTitle, formatCount } from "@/lib/format";
import type { Interval } from "@/lib/range";
import { RATING } from "@/lib/vitals/style";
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
 * The five vitals as tiles (each links to itself as the chart's metric) and the chosen metric's p75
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
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 [&>*]:min-w-0">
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
              className="tray group relative block rounded-2xl p-1 transition-transform hover:-translate-y-0.5"
            >
              {active && <motion.span layoutId="vital-active" aria-hidden className="absolute inset-0 rounded-2xl ring-2 ring-accent" transition={reduce ? { duration: 0 } : SPRING} />}
              <div className="card relative rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-muted">{VITAL_NAMES[m].short}</span>
                  {r && (
                    <span className={`inline-flex items-center gap-1 text-[0.7rem] font-semibold ${RATING[r].text}`}>
                      <span aria-hidden className={`size-1.5 rounded-full ${RATING[r].bg}`} />
                      {RATING[r].label}
                    </span>
                  )}
                </div>
                <p className="tabular mt-1.5 font-display text-2xl font-semibold tracking-tight">{formatVital(m, s.p75)}</p>
                <RatingBar score={s} className="mt-2.5 h-1.5" />
                <p className="mt-1.5 truncate text-[0.7rem] text-muted">{formatCount(s.samples)} page loads</p>
              </div>
            </Link>
          );
        })}
      </div>

      <section className="card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-base font-semibold tracking-tight">
            {VITAL_NAMES[metric].long} <span className="font-normal text-muted">· 75th percentile</span>
          </h2>
          <p className="text-xs text-muted">{VITAL_NAMES[metric].about}</p>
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
          <ol className="relative flex h-full items-end gap-[3px]" aria-label={`${VITAL_NAMES[metric].short} per ${interval}`}>
            {series.map((p, i) => {
              const r = p.p75 === null ? null : rate(metric, p.p75);
              return (
                <li key={p.t} className="group relative flex h-full flex-1 items-end" title={`${bucketTitle(p.t, interval, timeZone)}: ${p.p75 === null ? "no page loads" : `${formatVital(metric, p.p75)} over ${formatCount(p.samples)} page loads`}`}>
                  {r ? (
                    <motion.span
                      className={`w-full rounded-t-[5px] ${RATING[r].bg} opacity-80 transition-opacity group-hover:opacity-100`}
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
        <div className="mt-2 flex gap-[3px] text-[0.68rem] text-muted">
          {series.map((p, i) => (
            <span key={p.t} className="flex-1 overflow-visible whitespace-nowrap">
              {i % labelEvery === 0 ? bucketLabel(p.t, interval, timeZone) : ""}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
