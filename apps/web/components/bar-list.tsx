import { formatCount } from "@/lib/format";
import type { Row } from "@/lib/stats";

/**
 * Ranked table with a proportional bar behind each label. Value at the bar end.
 * `label` turns a stored value into display text; null means "show emptyLabel".
 */
export function BarList({
  rows,
  keyLabel,
  emptyLabel,
  label = (key) => key || null,
  countLabel = "Views",
}: {
  rows: Row[];
  keyLabel: string;
  emptyLabel: string;
  label?: (key: string) => string | null;
  countLabel?: string;
}) {
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">No data for this period</p>;
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <table className="mt-3 w-full text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="pb-2 text-left font-medium">{keyLabel}</th>
          <th className="w-20 pb-2 text-right font-medium">Visitors</th>
          <th className="w-20 pb-2 text-right font-medium">{countLabel}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const text = label(r.key);
          return (
            <tr key={r.key}>
              <td className="py-0.5 pr-3">
                <div className="relative h-7">
                  <div className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${(r.visitors / max) * 100}%`, background: "var(--bar)" }} />
                  <span className="relative block truncate px-2 leading-7" title={text ?? emptyLabel}>
                    {text ?? <span className="text-muted">{emptyLabel}</span>}
                  </span>
                </div>
              </td>
              <td className="tabular text-right font-medium">{formatCount(r.visitors)}</td>
              <td className="tabular text-right text-muted">{formatCount(r.pageviews)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
