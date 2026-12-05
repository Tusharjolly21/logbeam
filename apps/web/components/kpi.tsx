import type { ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon } from "./icons";

/** Change against the previous period as a small tinted pill. `lowerIsBetter` flips which direction is green. */
export function Delta({ change, lowerIsBetter = false }: { change: number; lowerIsBetter?: boolean }) {
  const good = lowerIsBetter ? change <= 0 : change >= 0;
  const Arrow = change >= 0 ? ArrowUpIcon : ArrowDownIcon;
  return (
    <span className={`tabular inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium ${good ? "bg-good/10 text-good" : "bg-critical/10 text-critical"}`}>
      <Arrow width={11} height={11} strokeWidth={2} />
      {Math.abs(change)}%
    </span>
  );
}

/** One headline number with its change against the previous period. `value` may be a count-up. */
export function Kpi({ label, value, change, hint, lowerIsBetter = false }: { label: string; value: ReactNode; change: number | null; hint?: string; lowerIsBetter?: boolean }) {
  return (
    <div title={hint}>
      <div className="text-[0.8125rem] font-medium text-muted">{label}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="tabular font-display text-[1.85rem] font-semibold leading-none tracking-tight">{value}</span>
        {change !== null && <Delta change={change} lowerIsBetter={lowerIsBetter} />}
      </div>
    </div>
  );
}
