import { deleteGoal } from "@/app/dashboard/[siteId]/goals/actions";
import { formatCount, formatRate } from "@/lib/format";
import type { GoalsReport } from "@/lib/goals/report";

/** Goals with converting visitors, conversions and conversion rate. */
export function GoalsTable({ report, siteId }: { report: GoalsReport; siteId: string }) {
  if (report.rows.length === 0) {
    return <p className="py-10 text-center text-sm text-muted">No goals yet. Add a page or a custom event above.</p>;
  }
  const max = Math.max(1, ...report.rows.map((r) => r.visitors));
  return (
    <div className="overflow-x-auto">
      <table className="mt-3 w-full min-w-[32rem] text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-2 text-left font-medium">Goal</th>
            <th className="w-24 pb-2 text-right font-medium">Visitors</th>
            <th className="w-24 pb-2 text-right font-medium">Conversions</th>
            <th className="w-20 pb-2 text-right font-medium">Rate</th>
            <th className="w-16 pb-2" />
          </tr>
        </thead>
        <tbody>
          {report.rows.map((g) => (
            <tr key={g.id}>
              <td className="py-0.5 pr-3">
                <div className="relative min-h-9">
                  <div className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${(g.visitors / max) * 100}%`, background: "var(--bar)" }} />
                  <div className="relative px-2 py-1">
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
              <td className="tabular text-right font-medium">{formatRate(g.rate)}</td>
              <td className="text-right">
                <form action={deleteGoal}>
                  <input type="hidden" name="siteId" value={siteId} />
                  <input type="hidden" name="id" value={g.id} />
                  <button type="submit" className="text-xs text-muted hover:text-critical" aria-label={`Delete goal ${g.name}`}>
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
