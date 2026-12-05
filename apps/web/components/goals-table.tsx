import { deleteGoal } from "@/app/dashboard/[siteId]/goals/actions";
import { formatCount, formatRate } from "@/lib/format";
import type { GoalsReport } from "@/lib/goals/report";
import { EmptyState } from "./card";
import { FlagIcon } from "./icons";

/** Goals with converting visitors, conversions and conversion rate. */
export function GoalsTable({ report, siteId }: { report: GoalsReport; siteId: string }) {
  if (report.rows.length === 0) {
    return (
      <EmptyState icon={<FlagIcon />} title="No goals yet">
        Add a page visit or a custom event above to start counting conversions.
      </EmptyState>
    );
  }
  const max = Math.max(1, ...report.rows.map((r) => r.visitors));
  return (
    <div className="overflow-x-auto">
      <table className="mt-4 w-full min-w-[34rem] text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-2 text-left font-medium">Goal</th>
            <th className="w-24 pb-2 text-right font-medium">Visitors</th>
            <th className="w-28 pb-2 text-right font-medium">Conversions</th>
            <th className="w-24 pb-2 text-right font-medium">Rate</th>
            <th className="w-20 pb-2" />
          </tr>
        </thead>
        <tbody>
          {report.rows.map((g) => (
            <tr key={g.id} className="group">
              <td className="py-[3px] pr-3">
                <div className="relative min-h-11">
                  <div
                    className="anim-bar absolute inset-y-0 left-0 rounded-lg transition-[width] duration-500 ease-out"
                    style={{ width: `${Math.max(2, (g.visitors / max) * 100)}%`, background: "linear-gradient(90deg, var(--bar-strong), var(--bar))" }}
                  />
                  <div className="relative px-3 py-1.5">
                    <div className="truncate font-medium">{g.name}</div>
                    <div className="truncate font-mono text-xs text-muted">
                      {g.kind === "page" ? "page " : "event "}
                      {g.match}
                    </div>
                  </div>
                </div>
              </td>
              <td className="tabular text-right font-medium">{formatCount(g.visitors)}</td>
              <td className="tabular text-right text-muted">{formatCount(g.conversions)}</td>
              <td className="text-right">
                <span className="tabular inline-block rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent">{formatRate(g.rate)}</span>
              </td>
              <td className="text-right">
                <form action={deleteGoal}>
                  <input type="hidden" name="siteId" value={siteId} />
                  <input type="hidden" name="id" value={g.id} />
                  <button type="submit" className="rounded-md px-2 py-1 text-xs text-muted transition-colors hover:bg-critical/10 hover:text-critical" aria-label={`Delete goal ${g.name}`}>
                    Delete
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
