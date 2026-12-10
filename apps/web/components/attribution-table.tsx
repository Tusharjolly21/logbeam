import Link from "next/link";
import type { ReactNode } from "react";
import { formatCount, formatMoney, formatRate } from "@/lib/format";
import { EmptyState } from "./card";
import { InboxIcon } from "./icons";
import type { AttributionBy, AttributionRow } from "@/lib/revenue/types";

/** What `""` means in each view: the visitor had no earlier page view, or the value was blank. */
export const UNKNOWN_LABEL: Record<AttributionBy, string> = {
  source: "Direct or unknown",
  landing: "Unknown",
  campaign: "No campaign or unknown",
};

/**
 * Net revenue per key, with a bar showing each row's share of the largest. `href` makes each
 * row open its drill-down. `compact` drops the purchases column, for narrow places like a drawer.
 */
export function AttributionTable({
  rows,
  keyLabel,
  unknownLabel,
  currency,
  label = (key) => key || null,
  mark,
  href,
  rate,
  compact = false,
}: {
  rows: AttributionRow[];
  keyLabel: string;
  /** Shown for the empty key. */
  unknownLabel: string;
  currency: string;
  /** Display text for a key; null shows `unknownLabel`. */
  label?: (key: string) => string | null;
  /** Small tile before a label. */
  mark?: (key: string) => ReactNode;
  href?: (key: string) => string;
  /** Adds a "Bought" column: the share of a landing page's visitors who bought (0..1, null when unknown). */
  rate?: (key: string) => number | null;
  compact?: boolean;
}) {
  if (rows.length === 0)
    return (
      <EmptyState icon={<InboxIcon />} title="No revenue to attribute in this period">
        Try a longer date range.
      </EmptyState>
    );
  const max = Math.max(1, ...rows.map((r) => r.revenueCents));
  return (
    <div className={compact ? "mt-3" : "tray mt-4 overflow-x-auto"}>
      <table className={compact ? "dtable w-full table-fixed" : "dtable min-w-[640px]"}>
        <thead>
          <tr>
            <th className="text-left">{keyLabel}</th>
            <th className="w-24 text-right">Customers</th>
            {!compact && <th className="w-24 text-right">Purchases</th>}
            {rate && (
              <th className="w-24 text-right" title="Paying customers out of the visitors who landed on the page in this period">
                Bought
              </th>
            )}
            <th className="w-28 whitespace-nowrap text-right">Net revenue</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const text = label(r.key);
            const content = (
              <>
                {mark?.(r.key)}
                <span className={`min-w-0 truncate ${text === null ? "text-muted" : ""}`}>{text ?? unknownLabel}</span>
              </>
            );
            return (
              <tr key={r.key || "(none)"} className="group">
                <td className="relative">
                  <span
                    aria-hidden
                    className="anim-bar absolute inset-y-1.5 left-2 rounded-lg transition-[filter] group-hover:brightness-95"
                    style={{
                      width: `calc(${Math.max(0, r.revenueCents / max)} * (100% - 1rem))`,
                      background: "var(--bar-fill)",
                    }}
                  />
                  {href ? (
                    <Link href={href(r.key)} scroll={false} title={text ?? unknownLabel} className="relative flex items-center gap-2 px-2.5 hover:underline">
                      {content}
                    </Link>
                  ) : (
                    <span title={text ?? unknownLabel} className="relative flex items-center gap-2 px-2.5">
                      {content}
                    </span>
                  )}
                </td>
                <td className="tabular text-right text-muted">{formatCount(r.customers)}</td>
                {!compact && <td className="tabular text-right text-muted">{formatCount(r.purchases)}</td>}
                {rate && <td className="tabular text-right text-muted">{formatRate(rate(r.key))}</td>}
                <td className="tabular text-right font-medium">{formatMoney(r.revenueCents, currency)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
