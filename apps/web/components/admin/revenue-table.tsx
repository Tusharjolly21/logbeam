import type { RevenueRow } from "@/lib/admin/revenue";
import { usd } from "@/lib/admin/revenue";
import { formatShortDateTime } from "@/lib/format";
import { Avatar } from "../avatar";
import { EmptyState } from "../card";
import { CoinIcon } from "../icons";
import { ZoneTag } from "../viewer-clock";
import { PlanPill } from "./plan-pill";

/** Workspaces with a plan: owner, plan, what it brings a month, and when billing last changed. Cards on phones. */
export function RevenueTable({ rows, timeZone, empty }: { rows: RevenueRow[]; timeZone: string; empty: string }) {
  if (rows.length === 0)
    return (
      <div className="card">
        <EmptyState icon={<CoinIcon />} title={empty} />
      </div>
    );
  const who = (r: RevenueRow) => r.name ?? r.email?.split("@")[0] ?? r.workspaceName;
  const money = (r: RevenueRow) =>
    r.monthlyCents > 0 ? (
      <span className="tabular font-medium">{usd(r.monthlyCents)}</span>
    ) : r.listMonthlyCents > 0 ? (
      <span className="tabular text-muted" title="What this plan brings once it pays">
        {usd(r.listMonthlyCents)} waiting
      </span>
    ) : (
      <span className="text-muted">–</span>
    );
  return (
    <>
      <div className="tray sm:hidden">
        <ul className="tray-body divide-y divide-[var(--border)]">
          {rows.map((r) => (
            <li key={r.workspaceId} className="flex items-start gap-3 bg-surface-1 p-4">
              <Avatar seed={r.ownerId ?? r.workspaceId} size={32} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="truncate font-medium">{who(r)}</p>
                <p className="truncate text-xs text-muted">{r.email ?? r.workspaceName}</p>
                <PlanPill plan={r.plan} />
              </div>
              <span className="text-sm">{money(r)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="tray overflow-x-auto max-sm:hidden">
        <table className="dtable min-w-[760px]">
          <thead>
            <tr>
              <th className="text-left">Customer</th>
              <th className="text-left">Plan</th>
              <th className="text-right">A month</th>
              <th className="text-right">
                Last change
                <ZoneTag />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.workspaceId}>
                <td className="max-w-80">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar seed={r.ownerId ?? r.workspaceId} size={32} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{who(r)}</span>
                      <span className="block truncate text-xs text-muted">
                        {r.email ? (
                          <a href={`mailto:${r.email}`} className="hover:text-ink hover:underline">
                            {r.email}
                          </a>
                        ) : null}
                        {r.email ? " · " : ""}
                        {r.workspaceName}
                      </span>
                    </span>
                  </span>
                </td>
                <td>
                  <PlanPill plan={r.plan} />
                </td>
                <td className="whitespace-nowrap text-right">{money(r)}</td>
                <td className="whitespace-nowrap text-right text-muted">{formatShortDateTime(r.lastEventAt, timeZone)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
