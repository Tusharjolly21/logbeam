import { ConfirmDelete } from "@/components/confirm-dialog";
import Link from "next/link";
import { deleteGoal } from "@/app/dashboard/[siteId]/goals/actions";
import { formatCount, formatRate } from "@/lib/format";
import type { GoalsReport } from "@/lib/goals/report";
import type { ReactNode } from "react";
import { EmptyState } from "./card";
import { FlagIcon, TrashIcon } from "./icons";

/** Goals with the visitors who completed them, completions and rate. Each goal's name opens its goal page. */
export function GoalsTable({
  report,
  siteId,
  detailHref,
  empty,
  canEdit = true,
}: {
  report: GoalsReport;
  siteId: string;
  detailHref: (goalId: string) => string;
  empty?: ReactNode;
  /** False hides the delete buttons, for viewers and the public demo. */
  canEdit?: boolean;
}) {
  if (report.rows.length === 0) {
    return (
      empty ?? (
        <EmptyState icon={<FlagIcon />} title="No goals yet">
          Add a page visit or a custom event above to start counting them.
        </EmptyState>
      )
    );
  }
  const max = Math.max(1, ...report.rows.map((r) => r.visitors));
  return (
    <div className="tray mt-4 overflow-x-auto">
      <table className="dtable table-fixed max-sm:[&_td]:px-2 max-sm:[&_th]:px-2 sm:min-w-[34rem]">
        <thead>
          <tr>
            <th className="text-left">Goal</th>
            <th className="w-[4.5rem] text-right sm:w-24">Visitors</th>
            <th className="w-28 text-right max-sm:hidden">Completions</th>
            <th className="w-16 text-right sm:w-24">Rate</th>
            {canEdit && <th className="w-12 sm:w-14" />}
          </tr>
        </thead>
        <tbody>
          {report.rows.map((g) => (
            <tr key={g.id}>
              <td>
                <div className="relative">
                  <div
                    className="anim-bar absolute inset-y-0 left-0 rounded-lg transition-[width] duration-500 ease-out"
                    style={{ width: `${Math.max(2, (g.visitors / max) * 100)}%`, background: "var(--bar-fill)" }}
                  />
                  <div className="relative flex min-w-0 items-baseline gap-2 px-2.5 py-1">
                    <Link href={detailHref(g.id)} className="min-w-0 break-words font-medium hover:underline sm:truncate" title={`Open ${g.name}: trend, sources and rate`}>
                      {g.name}
                    </Link>
                    <span className="truncate font-mono text-xs text-muted max-sm:hidden">
                      {g.kind === "page" ? "page " : "event "}
                      {g.match}
                    </span>
                  </div>
                </div>
              </td>
              <td className="tabular text-right">{formatCount(g.visitors)}</td>
              <td className="tabular text-right text-muted max-sm:hidden">{formatCount(g.conversions)}</td>
              <td className="tabular text-right font-medium">{formatRate(g.rate)}</td>
              {canEdit && (
                <td className="text-right">
                  <ConfirmDelete
                    action={deleteGoal}
                    title="Delete this goal?"
                    subject={g.name}
                    description="It disappears from Goals and the dashboard. Your visitors and their activity stay, and you can add the goal again later."
                    confirmLabel="Delete goal"
                    trigger={
                      <button className="icon-btn ml-auto size-8 hover:!bg-critical/10 hover:!text-critical" aria-label={`Delete goal ${g.name}`} title="Delete goal">
                        <TrashIcon width={15} height={15} aria-hidden />
                      </button>
                    }
                  >
                    <input type="hidden" name="siteId" value={siteId} />
                    <input type="hidden" name="id" value={g.id} />
                  </ConfirmDelete>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
