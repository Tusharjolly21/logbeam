import type { FunnelStep } from "@/lib/admin/overview";
import { BarTrack } from "../bar-track";

/** Each step of the sign-up funnel as a row on a full-width track: how many reached it, and their share. */
export function FunnelSteps({ steps }: { steps: FunnelStep[] }) {
  return (
    <ol className="mt-4 space-y-1.5">
      {steps.map((s, i) => (
        <li key={s.key} className="group relative flex items-center gap-3 px-3 py-2 text-sm">
          <BarTrack percent={s.share * 100} />
          <span className="tabular relative w-4 shrink-0 text-xs text-muted">{i + 1}</span>
          <span className="relative min-w-0 flex-1 truncate">{s.label}</span>
          <span className="tabular relative font-medium">{s.count.toLocaleString("en")}</span>
          <span className="tabular relative w-11 text-right text-xs text-muted">{Math.round(s.share * 100)}%</span>
        </li>
      ))}
    </ol>
  );
}
