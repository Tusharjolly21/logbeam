import { CardIcon, CoinIcon, PersonIcon, RefreshIcon } from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { formatCount, formatMoney, percentChange } from "@/lib/format";
import type { RevenueSummary } from "@/lib/revenue/types";

/** "Dec 11" for 2026-12-11; the text itself when it is not a date. */
function formatRatesDate(day: string): string {
  const t = Date.parse(`${day}T12:00:00Z`);
  return Number.isNaN(t) ? day : new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(t);
}

/** Net revenue, paying customers, purchases and refunds of the period. */
export function RevenueSummaryCard({ summary, previous }: { summary: RevenueSummary; previous: RevenueSummary }) {
  const money = (cents: number) => formatMoney(cents, summary.currency);
  // Changes only make sense in one currency, and against a period that had sales.
  const comparable = previous.currency === summary.currency;
  const change = (now: number, before: number) => (comparable && before > 0 ? percentChange(now, before) : null);
  return (
    <section>
      <KpiStrip standalone columns={4}>
          <Kpi label="Net revenue" icon={<CoinIcon />} hint="Purchases minus refunds, in the currency with the most sales. Sales in other currencies are converted at the day's exchange rate, unless the payment provider said what they were worth." value={money(summary.netCents)} change={change(summary.netCents, previous.netCents)} />
          <Kpi
            label="Paying customers"
            icon={<PersonIcon />}
            hint="Different customers with a purchase above zero. A customer is the user id when your server sends one, else the visitor."
            value={formatCount(summary.payingCustomers)}
            change={change(summary.payingCustomers, previous.payingCustomers)}
          />
          <Kpi label="Purchases" icon={<CardIcon />} value={formatCount(summary.purchases)} change={change(summary.purchases, previous.purchases)} />
          <Kpi
            label="Refunds"
            icon={<RefreshIcon />}
            hint="Refund events, and the money they took back."
            value={summary.refunds ? `${formatCount(summary.refunds)} · ${money(summary.refundedCents)}` : "0"}
            change={null}
          />
      </KpiStrip>
      {summary.convertedEvents > 0 && (
        <p className="mt-3 px-1 text-xs text-muted">
          Includes {summary.convertedEvents === 1 ? "1 sale or refund" : `${formatCount(summary.convertedEvents)} sales or refunds`} in another currency, turned into {summary.currency} at the European Central Bank&apos;s rate of {formatRatesDate(summary.ratesDate)}, so the totals are close, not exact.
        </p>
      )}
      {summary.otherCurrencyEvents > 0 && (
        <p className="mt-3 px-1 text-xs text-muted">
          {summary.otherCurrencyEvents === 1 ? "1 sale or refund" : `${formatCount(summary.otherCurrencyEvents)} sales or refunds`} in another currency {summary.otherCurrencyEvents === 1 ? "is" : "are"} left out of these totals: there is no exchange rate for {summary.otherCurrencyEvents === 1 ? "it" : "them"} right now.
        </p>
      )}
    </section>
  );
}
