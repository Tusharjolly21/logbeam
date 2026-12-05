import { formatCount, formatMoney } from "@/lib/format";
import type { AttributionBy, AttributionRow } from "@/lib/revenue/types";

/** What `""` means in each view: the visitor had no earlier page view, or the value was blank. */
export const UNKNOWN_LABEL: Record<AttributionBy, string> = {
  source: "Direct or unknown",
  landing: "Unknown",
  campaign: "No campaign or unknown",
};

/** Net revenue by first touch, with a bar showing each row's share of the largest. */
export function AttributionTable({ rows, by, currency }: { rows: AttributionRow[]; by: AttributionBy; currency: string }) {
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">No revenue to attribute in this period</p>;
  const max = Math.max(1, ...rows.map((r) => r.revenueCents));
  return (
    <table className="mt-3 w-full text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="pb-2 text-left font-medium">{{ source: "Source", landing: "Landing page", campaign: "Campaign" }[by]}</th>
          <th className="w-24 pb-2 text-right font-medium">Customers</th>
          <th className="w-24 pb-2 text-right font-medium">Purchases</th>
          <th className="w-28 pb-2 text-right font-medium">Net revenue</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key || "(none)"} className="border-t border-line">
            <td className="relative py-2 pr-3">
              <span aria-hidden className="absolute inset-y-1 left-0 rounded bg-accent/10" style={{ width: `${Math.max(0, r.revenueCents / max) * 100}%` }} />
              <span className={`relative px-2 ${r.key ? "" : "text-muted"}`}>{r.key || UNKNOWN_LABEL[by]}</span>
            </td>
            <td className="tabular py-2 text-right text-muted">{formatCount(r.customers)}</td>
            <td className="tabular py-2 text-right text-muted">{formatCount(r.purchases)}</td>
            <td className="tabular py-2 text-right font-medium">{formatMoney(r.revenueCents, currency)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
