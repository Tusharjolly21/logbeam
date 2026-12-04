import { formatCount, formatRate } from "@/lib/format";
import type { FunnelReport } from "@/lib/funnels/report";

/**
 * One row per step: a bar sized against the first step, visitors, share of the first step,
 * and how many dropped off since the previous step.
 */
export function FunnelChart({ report }: { report: FunnelReport }) {
  const first = Math.max(1, report.steps[0]?.visitors ?? 0);
  return (
    <ol className="mt-4 space-y-3">
      {report.steps.map((s, i) => (
        <li key={i}>
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
            <span className="min-w-0 truncate">
              <span className="mr-2 text-xs text-muted">{i + 1}</span>
              <span className="font-medium">{s.name}</span>
              <span className="ml-2 font-mono text-xs text-muted">
                {s.kind} {s.match}
              </span>
            </span>
            <span className="tabular shrink-0">
              <span className="font-medium">{formatCount(s.visitors)}</span>
              <span className="ml-2 text-muted">{formatRate(s.ofFirst)}</span>
            </span>
          </div>
          <div className="h-6 rounded bg-surface-0" role="presentation">
            <div className="h-6 rounded bg-accent" style={{ width: `${(s.visitors / first) * 100}%`, minWidth: s.visitors > 0 ? 2 : 0 }} />
          </div>
          {i > 0 && s.dropped > 0 && <p className="mt-1 text-xs text-muted">{formatCount(s.dropped)} dropped off since the previous step</p>}
        </li>
      ))}
    </ol>
  );
}
