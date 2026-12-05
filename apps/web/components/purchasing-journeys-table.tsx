import Link from "next/link";
import { countryFlag } from "@/lib/dashboard/labels";
import { formatCount, formatDateTime, formatMoney, formatSpan } from "@/lib/format";
import { visitorLabel } from "@/lib/journeys/label";
import type { PurchasingJourney } from "@/lib/revenue/journeys";
import { EmptyState } from "./card";
import { CardIcon } from "./icons";
import { VisitorAvatar } from "./visitor-avatar";

/** Purchases, newest first, each with how the buyer got there. A row opens the journey that ended in it. */
export function PurchasingJourneysTable({ rows, basePath, query }: { rows: PurchasingJourney[]; basePath: string; query: Record<string, string | undefined> }) {
  if (rows.length === 0) return <EmptyState icon={<CardIcon />} title="No purchases in this period">Try a longer date range.</EmptyState>;
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-2 text-left font-medium">Customer</th>
            <th className="pb-2 text-right font-medium">Amount</th>
            <th className="pb-2 pl-6 text-left font-medium">Came from · landed on</th>
            <th className="w-20 pb-2 text-right font-medium">Pages</th>
            <th className="pb-2 text-right font-medium">Time to pay</th>
            <th className="pb-2 text-right font-medium">Paid</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const label = visitorLabel(r.purchase.visitorId);
            const params = new URLSearchParams({ ...(query.range ? { range: query.range } : {}), ...(query.from ? { from: query.from } : {}), ...(query.to ? { to: query.to } : {}), payment: r.purchase.ts });
            const flag = countryFlag(r.country);
            return (
              <tr key={r.purchase.eventId} className="row-hover border-t border-line">
                <td className="py-2.5 pr-3">
                  <Link href={`${basePath}/visitors/${encodeURIComponent(r.purchase.visitorId)}?${params}`} className="flex items-center gap-2.5 rounded-lg hover:underline">
                    <VisitorAvatar label={label} />
                    <span className="font-medium">{label}</span>
                    {flag && <span aria-hidden>{flag}</span>}
                  </Link>
                </td>
                <td className="tabular py-2 text-right font-medium" title={r.purchase.orderId ? `Order ${r.purchase.orderId}` : undefined}>
                  {formatMoney(r.purchase.amountCents, r.purchase.currency)}
                </td>
                <td className="max-w-64 truncate py-2 pl-6 pr-3" title={r.known ? `${r.cameFrom || "Direct"} · ${r.landedOn || "(no page view)"}` : undefined}>
                  {r.known ? (
                    <>
                      <span className="text-muted">{r.cameFrom || "Direct"}</span> · {r.landedOn || "–"}
                    </>
                  ) : (
                    <span className="text-muted" title="This visitor was not seen in the 30 days before paying, for example because they paid on another device.">
                      Not seen before paying
                    </span>
                  )}
                </td>
                <td className="tabular py-2 text-right text-muted">{r.known ? formatCount(r.pagesBefore) : "–"}</td>
                <td className="py-2 text-right text-muted">{r.timeToPaySeconds === null ? "–" : r.timeToPaySeconds < 1 ? "Same visit" : formatSpan(r.timeToPaySeconds)}</td>
                <td className="py-2 text-right text-muted">{formatDateTime(r.purchase.ts)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
