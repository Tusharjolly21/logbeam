import type { PlanUse } from "@/lib/admin/usage";
import { NEAR_LIMIT } from "@/lib/admin/usage";
import { formatCount } from "@/lib/format";
import { Avatar } from "../avatar";
import { StatusPill } from "../settings/settings-ui";

const pct = (share: number) => `${Math.round(share * 100)}%`;

/**
 * Each workspace's events this month against its plan, fullest first. The bar is what is used; the thin mark is
 * where the month is heading at this pace.
 */
export function PlanUseList({ rows }: { rows: PlanUse[] }) {
  if (rows.length === 0) return <p className="mt-4 text-sm text-muted">No workspace has a plan with a monthly limit yet.</p>;
  return (
    <ul className="mt-3 divide-y divide-[var(--border)]">
      {rows.map((r) => {
        const over = r.share >= 1;
        const near = !over && r.paceShare >= NEAR_LIMIT;
        return (
          <li key={r.account.id} className="flex min-w-0 items-start gap-3 py-3 text-sm">
            <Avatar seed={r.account.id} size={28} />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-medium">{r.account.email}</span>
                <span className="tabular shrink-0 font-medium">
                  {formatCount(r.used)} <span className="font-normal text-muted">/ {formatCount(r.limit)}</span>
                </span>
              </div>
              <div
                className="relative mt-2 h-1.5 overflow-hidden rounded-full"
                style={{ background: "var(--bar-track)" }}
                role="img"
                aria-label={`${pct(r.share)} of the plan used, on pace for ${pct(r.paceShare)}`}
              >
                <span
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{ width: `${Math.min(100, r.share * 100)}%`, background: over ? "var(--tone-red)" : "var(--bar-fill)" }}
                />
                {r.paceShare > r.share && (
                  <span
                    className="absolute inset-y-0 w-0.5 bg-ink/40"
                    style={{ left: `calc(${Math.min(100, r.paceShare * 100)}% - 2px)` }}
                  />
                )}
              </div>
              <div className="mt-2 flex min-w-0 items-center justify-between gap-3">
                <span className="tabular truncate text-xs text-muted">
                  {pct(r.share)} used · on pace for {pct(r.paceShare)}
                </span>
                {over ? <StatusPill tone="bad">Over</StatusPill> : near ? <StatusPill tone="busy">Near limit</StatusPill> : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
