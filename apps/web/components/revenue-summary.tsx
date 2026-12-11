import { CardIcon, CoinIcon, PersonIcon, RefreshIcon } from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { formatCount, formatMoney, percentChange } from "@/lib/format";
import type { RevenueSummary } from "@/lib/revenue/types";

/** Net revenue, paying customers, purchases and refunds of the period. */
export function RevenueSummaryCard({ summary, previous }: { summary: RevenueSummary; previous: RevenueSummary }) {
  const money = (cents: number) => formatMoney(cents, summary.currency);
  // Changes only make sense in one currency, and against a period that had sales.
  const comparable = previous.currency === summary.currency;
  const change = (now: number, before: number) => (comparable && before > 0 ? percentChange(now, before) : null);
  return (
    <section>
      <KpiStrip standalone columns={4}>
          <Kpi label="Net revenue" icon={<CoinIcon />} hint="Purchases minus refunds, in the currency with the most sales." value={money(summary.netCents)} change={change(summary.netCents, previous.netCents)} />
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
      {summary.otherCurrencyEvents > 0 && (
        <p className="mt-3 px-1 text-xs text-muted">
          {summary.otherCurrencyEvents === 1 ? "1 sale or refund" : `${formatCount(summary.otherCurrencyEvents)} sales or refunds`} in another currency {summary.otherCurrencyEvents === 1 ? "is" : "are"} left out of these totals: the payment provider did not say what {summary.otherCurrencyEvents === 1 ? "it is" : "they are"} worth in {summary.currency}. Dodo payments say so, from the day they were sent.
        </p>
      )}
    </section>
  );
}
