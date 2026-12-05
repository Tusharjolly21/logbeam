import { bucketTitle, percentChange } from "@/lib/format";
import { ALL_METRICS, metricSeries, type MetricDef } from "@/lib/stats/metrics";
import type { Point, Summary } from "@/lib/stats/types";

const W = 320;
const H = 72;

/** One small chart per metric, each on its own scale, so a quiet metric is not flattened by a busy one. */
export function AllMetrics({ series, summary, previous, interval }: { series: Point[]; summary: Summary; previous: Summary; interval: "hour" | "day" }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {ALL_METRICS.map((m) => (
        <MetricTile key={m.key} def={m} series={series} summary={summary} previous={previous} interval={interval} />
      ))}
    </div>
  );
}

function MetricTile({ def, series, summary, previous, interval }: { def: MetricDef; series: Point[]; summary: Summary; previous: Summary; interval: "hour" | "day" }) {
  const values = metricSeries(def, series);
  const max = Math.max(...values, 0);
  const n = values.length;
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => (max === 0 ? H - 2 : H - 2 - (v / max) * (H - 8));
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const peak = max > 0 ? values.indexOf(max) : -1;
  const change = percentChange(def.of(summary), def.of(previous));
  return (
    <figure className="rounded-lg border border-line bg-surface-0 p-3" title={def.hint}>
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">{def.label}</span>
        {change !== null && (
          <span className={`tabular text-xs font-medium ${change >= 0 ? "text-good" : "text-critical"}`}>
            {change >= 0 ? "▲" : "▼"} {Math.abs(change)}%
          </span>
        )}
      </figcaption>
      <div className="tabular mt-1 text-2xl font-semibold">{def.format(def.of(summary))}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-[72px] w-full" role="img" aria-label={`${def.label} over time${peak >= 0 ? `, highest ${def.format(max)} on ${bucketTitle(series[peak]!.t, interval)}` : ""}`} preserveAspectRatio="none">
        <path d={`${line}L${x(n - 1).toFixed(1)},${H}L${x(0).toFixed(1)},${H}Z`} fill="var(--accent-wash)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {peak >= 0 && (
        <p className="mt-1 text-xs text-muted">
          Highest {def.format(max)} · {bucketTitle(series[peak]!.t, interval)}
        </p>
      )}
    </figure>
  );
}
