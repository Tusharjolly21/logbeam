/** One headline number with its change against the previous period (▲/▼ percent). */
export function Kpi({ label, value, change, hint, lowerIsBetter = false }: { label: string; value: string; change: number | null; hint?: string; lowerIsBetter?: boolean }) {
  const good = lowerIsBetter ? (change ?? 0) <= 0 : (change ?? 0) >= 0;
  return (
    <div title={hint}>
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="tabular text-2xl font-semibold">{value}</span>
        {change !== null && (
          <span className={`tabular text-xs font-medium ${good ? "text-good" : "text-critical"}`}>
            {change >= 0 ? "▲" : "▼"} {Math.abs(change)}%
          </span>
        )}
      </div>
    </div>
  );
}
