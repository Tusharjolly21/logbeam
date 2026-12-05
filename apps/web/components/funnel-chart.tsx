import { formatCount, formatRate } from "@/lib/format";
import type { FunnelReport } from "@/lib/funnels/report";

/**
 * One block per step: a bar sized against the first step, visitors and the share of the first step.
 * Between two steps, the share that carried on and how many dropped off.
 */
export function FunnelChart({ report }: { report: FunnelReport }) {
  const first = Math.max(1, report.steps[0]?.visitors ?? 0);
  return (
    <ol className="mt-6">
      {report.steps.map((s, i) => {
        const prev = report.steps[i - 1];
        const carried = prev && prev.visitors > 0 ? s.visitors / prev.visitors : null;
        return (
          <li key={i}>
            {prev && (
              <div className="ml-4 flex items-center gap-3 border-l border-dashed border-line-strong py-2.5 pl-6 text-xs text-muted">
                <span className="tabular rounded-full bg-surface-0 px-2 py-0.5 font-medium text-ink ring-1 ring-line">{formatRate(carried)} continue</span>
                {s.dropped > 0 && <span className="tabular">{formatCount(s.dropped)} dropped off</span>}
              </div>
            )}
            <div className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-sm font-semibold text-accent ring-1 ring-accent/20">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="min-w-0 truncate">
                    <span className="font-medium">{s.name}</span>
                    <span className="ml-2 font-mono text-xs text-muted">
                      {s.kind} {s.match}
                    </span>
                  </span>
                  <span className="tabular shrink-0 text-sm">
                    <span className="font-semibold">{formatCount(s.visitors)}</span>
                    <span className="ml-2 text-muted">{formatRate(s.ofFirst)}</span>
                  </span>
                </div>
                <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-surface-0 ring-1 ring-inset ring-line" role="presentation">
                  <div
                    className="anim-bar h-full rounded-full bg-[image:var(--beam)] transition-[width] duration-500 ease-out"
                    style={{ width: `${(s.visitors / first) * 100}%`, minWidth: s.visitors > 0 ? 6 : 0, opacity: 1 - Math.min(i, 5) * 0.1 }}
                  />
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
