import { Kpi } from "@/components/kpi";
import { formatCount, formatMoney, percentChange } from "@/lib/format";
import type { RevenueSummary } from "@/lib/revenue/types";

/** Net revenue, paying customers, purchases and refunds of the period. */
export function RevenueSummaryCard({ summary, previous }: { summary: RevenueSummary; previous: RevenueSummary }) {
  const money = (cents: number) => formatMoney(cents, summary.currency);
  // Changes only make sense in one currency, and against a period that had sales.
  const comparable = previous.currency === summary.currency;
  const change = (now: number, before: number) => (comparable && before > 0 ? percentChange(now, before) : null);
  return (
    <section className="card overflow-hidden">
      <div className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
        <div className="bg-surface-1 px-5 py-4">
          <Kpi label="Net revenue" hint="Purchases minus refunds, in the currency with the most sales." value={money(summary.netCents)} change={change(summary.netCents, previous.netCents)} />
        </div>
        <div className="bg-surface-1 px-5 py-4">
          <Kpi
            label="Paying customers"
            hint="Different customers with a purchase above zero. A customer is the user id when your server sends one, else the visitor."
            value={formatCount(summary.payingCustomers)}
            change={change(summary.payingCustomers, previous.payingCustomers)}
          />
        </div>
        <div className="bg-surface-1 px-5 py-4">
          <Kpi label="Purchases" value={formatCount(summary.purchases)} change={change(summary.purchases, previous.purchases)} />
        </div>
        <div className="bg-surface-1 px-5 py-4">
          <Kpi
            label="Refunds"
            hint="Refund events, and the money they took back."
            value={summary.refunds ? `${formatCount(summary.refunds)} · ${money(summary.refundedCents)}` : "0"}
            change={null}
          />
        </div>
      </div>
      {summary.otherCurrencyEvents > 0 && (
        <p className="border-t border-line px-5 py-2.5 text-xs text-muted">
          {formatCount(summary.otherCurrencyEvents)} purchases or refunds in other currencies are not in these numbers. LogBeam does not convert currencies.
        </p>
      )}
    </section>
  );
}
