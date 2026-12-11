import Link from "next/link";
import { countryFlag } from "@/lib/dashboard/labels";
import {
  formatCount,
  formatDateTime,
  formatMoney,
  formatSpan,
} from "@/lib/format";
import type { KnownPerson } from "@/lib/journeys/who";
import { buyerWho } from "@/lib/revenue/buyer";
import type { PurchasingJourney } from "@/lib/revenue/journeys";
import { EmptyState } from "./card";
import { CardIcon } from "./icons";
import { SourceMark } from "./source-mark";
import { VisitorAvatar } from "./visitor-avatar";
import { ZoneTag } from "./viewer-clock";

/** Purchases, newest first, each with how the buyer got there. A row opens the journey that ended in it. */
export function PurchasingJourneysTable({
  rows,
  people = {},
  basePath,
  query,
  timeZone = "UTC",
}: {
  rows: PurchasingJourney[];
  /** The signed-in person behind each buyer's visitor id, when known. */
  people?: Record<string, KnownPerson>;
  /** The viewer's clock (lib/viewer-clock). */
  timeZone?: string;
  basePath: string;
  query: Record<string, string | undefined>;
}) {
  if (rows.length === 0)
    return (
      <EmptyState icon={<CardIcon />} title="No purchases in this period">
        Try a longer date range.
      </EmptyState>
    );
  return (
    <div className="tray mt-4 overflow-x-auto">
      <table className="dtable min-w-[880px]">
        <thead>
          <tr>
            <th className="text-left">Customer</th>
            <th className="text-right">Amount</th>
            <th className="text-left">Came from · landed on</th>
            <th className="w-20 text-right">Pages</th>
            <th className="text-right">Time to pay</th>
            <th className="text-right">
              Paid
              <ZoneTag />
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const buyer = buyerWho(r.purchase.visitorId, r.purchase.payer, people[r.purchase.visitorId]);
            const params = new URLSearchParams({
              ...(query.range ? { range: query.range } : {}),
              ...(query.from ? { from: query.from } : {}),
              ...(query.to ? { to: query.to } : {}),
              payment: r.purchase.ts,
            });
            const flag = countryFlag(r.country);
            return (
              <tr key={r.purchase.eventId}>
                <td>
                  <Link
                    href={`${basePath}/visitors/${encodeURIComponent(r.purchase.visitorId)}?${params}`}
                    className="group flex min-w-0 max-w-72 items-center gap-2.5 rounded-lg"
                    title={buyer.detail ? `${buyer.name} · ${buyer.detail}` : buyer.name}
                  >
                    <VisitorAvatar label={buyer.avatarSeed} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-medium group-hover:underline">{buyer.name}</span>
                        {flag && <span aria-hidden>{flag}</span>}
                      </span>
                      {buyer.detail && <span className="block truncate text-xs text-muted">{buyer.detail}</span>}
                    </span>
                  </Link>
                </td>
                <td
                  className="tabular text-right font-medium"
                  title={
                    r.purchase.orderId
                      ? `Order ${r.purchase.orderId}`
                      : undefined
                  }
                >
                  {r.purchase.charged ? (
                    <span className="block whitespace-nowrap" title={`Charged ${formatMoney(r.purchase.charged.amountCents, r.purchase.charged.currency)}, worth ${formatMoney(r.purchase.amountCents, r.purchase.currency)} to you`}>
                      {formatMoney(r.purchase.charged.amountCents, r.purchase.charged.currency)}
                      <span className="block text-xs font-normal text-muted">{formatMoney(r.purchase.amountCents, r.purchase.currency)}</span>
                    </span>
                  ) : r.converted ? (
                    <span className="block whitespace-nowrap" title={`About ${formatMoney(r.converted.amountCents, r.converted.currency)} at the day's exchange rate`}>
                      {formatMoney(r.purchase.amountCents, r.purchase.currency)}
                      <span className="block text-xs font-normal text-muted">≈ {formatMoney(r.converted.amountCents, r.converted.currency)}</span>
                    </span>
                  ) : (
                    formatMoney(r.purchase.amountCents, r.purchase.currency)
                  )}
                </td>
                <td
                  className="max-w-64 truncate"
                  title={
                    r.known
                      ? `${r.cameFrom || "Direct"} · ${r.landedOn || "(no page view)"}`
                      : undefined
                  }
                >
                  {r.known ? (
                    <span className="inline-flex max-w-full items-center gap-2 align-middle">
                      <SourceMark referrer={r.cameFrom} />
                      <span className="truncate">
                        <span className="text-muted">
                          {r.cameFrom || "Direct"}
                        </span>{" "}
                        · {r.landedOn || "–"}
                      </span>
                    </span>
                  ) : (
                    <span
                      className="text-muted"
                      title="This visitor was not seen in the 30 days before paying, for example because they paid on another device."
                    >
                      Not seen before paying
                    </span>
                  )}
                </td>
                <td className="tabular text-right text-muted">
                  {r.known ? formatCount(r.pagesBefore) : "–"}
                </td>
                <td className="whitespace-nowrap text-right text-muted">
                  {r.timeToPaySeconds === null
                    ? "–"
                    : r.timeToPaySeconds < 1
                      ? "Same visit"
                      : formatSpan(r.timeToPaySeconds)}
                </td>
                <td className="whitespace-nowrap text-right text-muted">
                  {formatDateTime(r.purchase.ts, timeZone)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
