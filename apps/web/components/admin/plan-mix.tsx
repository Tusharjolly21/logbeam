import type { PlanMixRow } from "@/lib/admin/revenue";
import { usd } from "@/lib/admin/revenue";
import { BarTrack } from "../bar-track";

/** Revenue per plan on full-width tracks, with how many pay and how many are trying it. */
export function PlanMix({ rows }: { rows: PlanMixRow[] }) {
  if (rows.length === 0) return <p className="mt-4 text-sm text-muted">No paying or trialing workspaces yet.</p>;
  const max = Math.max(1, ...rows.map((r) => r.mrrCents));
  return (
    <ul className="mt-4 space-y-1.5">
      {rows.map((r) => (
        <li key={r.planId} className="group relative flex items-center gap-3 px-3 py-2 text-sm">
          <BarTrack percent={(r.mrrCents / max) * 100} />
          <span className="relative w-12 shrink-0 font-medium">{r.name}</span>
          <span className="relative min-w-0 flex-1 truncate text-xs text-muted">
            {r.paying} paying{r.trials ? ` · ${r.trials} in trial` : ""}
          </span>
          <span className="tabular relative font-medium">{usd(r.mrrCents)}</span>
        </li>
      ))}
    </ul>
  );
}
