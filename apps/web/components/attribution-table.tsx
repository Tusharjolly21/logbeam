import { formatCount, formatMoney } from "@/lib/format";
import { EmptyState } from "./card";
import { InboxIcon } from "./icons";
import type { AttributionBy, AttributionRow } from "@/lib/revenue/types";

/** What `""` means in each view: the visitor had no earlier page view, or the value was blank. */
export const UNKNOWN_LABEL: Record<AttributionBy, string> = {
  source: "Direct or unknown",
  landing: "Unknown",
  campaign: "No campaign or unknown",
};

/** Net revenue by first touch, with a bar showing each row's share of the largest. */
export function AttributionTable({
  rows,
  by,
  currency,
}: {
  rows: AttributionRow[];
  by: AttributionBy;
  currency: string;
}) {
  if (rows.length === 0)
    return (
      <EmptyState
        icon={<InboxIcon />}
        title="No revenue to attribute in this period"
      >
        Try a longer date range.
      </EmptyState>
    );
  const max = Math.max(1, ...rows.map((r) => r.revenueCents));
  return (
    <div className="tray mt-4 overflow-x-auto">
      <table className="dtable min-w-[560px]">
        <thead>
          <tr>
            <th className="text-left">
              {
                {
                  source: "Source",
                  landing: "Landing page",
                  campaign: "Campaign",
                }[by]
              }
            </th>
            <th className="w-24 text-right">Customers</th>
            <th className="w-24 text-right">Purchases</th>
            <th className="w-28 text-right">Net revenue</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key || "(none)"}>
              <td className="relative">
                <span
                  aria-hidden
                  className="anim-bar absolute inset-y-1.5 left-2 rounded-lg"
                  style={{
                    width: `calc(${Math.max(0, r.revenueCents / max)} * (100% - 1rem))`,
                    background:
                      "color-mix(in srgb, var(--tone-blue) var(--bar-mix), transparent)",
                  }}
                />
                <span
                  className={`relative px-2.5 ${r.key ? "" : "text-muted"}`}
                >
                  {r.key || UNKNOWN_LABEL[by]}
                </span>
              </td>
              <td className="tabular text-right text-muted">
                {formatCount(r.customers)}
              </td>
              <td className="tabular text-right text-muted">
                {formatCount(r.purchases)}
              </td>
              <td className="tabular text-right font-medium">
                {formatMoney(r.revenueCents, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
