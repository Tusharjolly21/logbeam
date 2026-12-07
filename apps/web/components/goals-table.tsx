import Link from "next/link";
import { deleteGoal } from "@/app/dashboard/[siteId]/goals/actions";
import { formatCount, formatRate } from "@/lib/format";
import type { GoalsReport } from "@/lib/goals/report";
import { EmptyState } from "./card";
import { FlagIcon } from "./icons";

/** Goals with converting visitors, conversions and conversion rate. Each goal's name opens the visitors who completed it. */
export function GoalsTable({ report, siteId, visitorsHref }: { report: GoalsReport; siteId: string; visitorsHref: (goalId: string) => string }) {
  if (report.rows.length === 0) {
    return (
      <EmptyState icon={<FlagIcon />} title="No goals yet">
        Add a page visit or a custom event above to start counting conversions.
      </EmptyState>
    );
  }
  const max = Math.max(1, ...report.rows.map((r) => r.visitors));
  return (
    <div className="tray mt-4 overflow-x-auto">
      <table className="dtable min-w-[34rem]">
        <thead>
          <tr>
            <th className="text-left">Goal</th>
            <th className="w-24 text-right">Visitors</th>
            <th className="w-28 text-right">Conversions</th>
            <th className="w-24 text-right">Rate</th>
            <th className="w-20" />
          </tr>
        </thead>
        <tbody>
          {report.rows.map((g) => (
            <tr key={g.id}>
              <td>
                <div className="relative">
                  <div
                    className="anim-bar absolute inset-y-0 left-0 rounded-lg transition-[width] duration-500 ease-out"
                    style={{ width: `${Math.max(2, (g.visitors / max) * 100)}%`, background: "color-mix(in srgb, var(--tone-green) var(--bar-mix), transparent)" }}
                  />
                  <div className="relative px-2.5 py-1.5">
                    <Link href={visitorsHref(g.id)} className="block truncate font-medium hover:underline" title={`See the visitors who completed ${g.name}`}>
                      {g.name}
                    </Link>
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
                <span className="tabular inline-block rounded-full bg-good/10 px-2 py-0.5 text-xs font-semibold text-good">{formatRate(g.rate)}</span>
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
