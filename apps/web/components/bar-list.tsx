import { formatCount } from "@/lib/format";
import type { Row } from "@/lib/stats";

/** Ranked list with a proportional bar behind each label. Value at the bar end. */
export function BarList({ title, keyLabel, rows, emptyKey }: { title: string; keyLabel: string; rows: Row[]; emptyKey: string }) {
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <section className="rounded-xl border border-line bg-surface-1 p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No data for this period</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-xs text-muted">
              <th className="pb-2 text-left font-medium">{keyLabel}</th>
              <th className="w-20 pb-2 text-right font-medium">Visitors</th>
              <th className="w-20 pb-2 text-right font-medium">Views</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="group">
                <td className="py-0.5 pr-3">
                  <div className="relative h-7">
                    <div
                      className="absolute inset-y-0 left-0 rounded-r"
                      style={{ width: `${(r.visitors / max) * 100}%`, background: "var(--bar)" }}
                    />
                    <span className="relative block truncate px-2 leading-7" title={r.key || emptyKey}>
                      {r.key || <span className="text-muted">{emptyKey}</span>}
                    </span>
                  </div>
                </td>
                <td className="tabular text-right font-medium">{formatCount(r.visitors)}</td>
                <td className="tabular text-right text-muted">{formatCount(r.pageviews)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
