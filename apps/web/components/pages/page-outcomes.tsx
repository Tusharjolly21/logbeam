import Link from "next/link";
import { formatCount, formatMoney, formatRate } from "@/lib/format";
import type { PageGoalRow, PageReport } from "@/lib/pages/report";
import type { RevenueEmptyState } from "@/lib/revenue/readiness";
import type { LandingMoney } from "@/lib/revenue/landing";
import { barPercent } from "@/lib/ui/bar";
import { BarTrack } from "../bar-track";
import { BagIcon, CoinIcon, EnterIcon, PeopleIcon, PlusIcon, TargetIcon } from "../icons";
import { Kpi, KpiStrip } from "../kpi";

/**
 * What people did after seeing one page: purchases by people who had seen it, and each goal reached later in
 * the same visit, out of the visits that saw the page. Only a purchase is a "purchase"; goals are "reached".
 */
export function PageOutcomes({
  report,
  visits,
  revenueEmpty,
  siteGoals,
  goalHref,
  goalsHref,
  revenueHref,
}: {
  report: Pick<PageReport, "goals" | "purchases" | "landing">;
  /** Visits that saw the page: the base of every goal's share. */
  visits: number;
  /** Why there are no purchases to count: read only when the site sold nothing in the period. */
  revenueEmpty: RevenueEmptyState | null;
  /** How many goals the site has, so a site whose goals are all this page itself isn't asked to add one. */
  siteGoals: number;
  goalHref: (goalId: string) => string;
  goalsHref: string;
  revenueHref: string;
}) {
  const p = report.purchases;
  return (
    <div className="mt-4 space-y-5">
      {p ? (
        <KpiStrip columns={3} standalone stack className="!shadow-none">
          <Kpi label="Purchases" icon={<BagIcon />} value={formatCount(p.purchases)} change={null} hint="Purchases by people who had viewed this page before buying (in the 30 days before), refunds aside." />
          <Kpi label="Buyers" icon={<PeopleIcon />} value={formatCount(p.buyers)} change={null} hint="Different customers among those purchases, free orders aside." />
          <Kpi label="Revenue" icon={<CoinIcon />} value={formatMoney(p.revenueCents, p.currency)} change={null} hint={`Those purchases added up in ${p.currency}, before refunds.`} />
        </KpiStrip>
      ) : null}
      {p && report.landing && <LandingLine money={report.landing} currency={p.currency} />}
      {p ? null : (
        <p className="inset flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm text-muted [&>svg]:size-[15px] [&>svg]:shrink-0">
          <BagIcon />
          {revenueEmpty?.kind === "setup" ? (
            <span>
              Connect your payments to see which pages people view before they buy.{" "}
              <Link href={revenueHref} className="font-medium text-ink hover:underline">
                Set up revenue
              </Link>
            </span>
          ) : (
            <span>No purchases on the site in this period.</span>
          )}
        </p>
      )}
      {report.goals.length === 0 ? (
        <p className="inset flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm text-muted [&>svg]:size-[15px] [&>svg]:shrink-0">
          <TargetIcon />
          {siteGoals > 0 ? (
            <span>Viewing this page completes every goal the site has, so there is nothing to reach afterwards.</span>
          ) : (
            <span>
              Add goals (a signup, a pricing visit) to see how often people reach them after this page.{" "}
              <Link href={goalsHref} className="inline-flex items-center gap-1 font-medium text-ink hover:underline [&>svg]:size-[13px]">
                <PlusIcon />
                Add a goal
              </Link>
            </span>
          )}
        </p>
      ) : (
        <GoalTable rows={report.goals} visits={visits} goalHref={goalHref} />
      )}
    </div>
  );
}

/** What the page earned as the first page people saw, in one plain sentence. */
function LandingLine({ money, currency }: { money: LandingMoney; currency: string }) {
  return (
    <p className="inset flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm text-muted [&>svg]:mt-0.5 [&>svg]:size-[15px] [&>svg]:shrink-0">
      <EnterIcon />
      <span>
        As a landing page:{" "}
        {money.customers === 0 ? (
          <>no buyer started on this page.</>
        ) : (
          <>
            <span className="font-medium text-ink">{formatMoney(money.revenueCents, currency)}</span> net from {formatCount(money.customers)} {money.customers === 1 ? "buyer" : "buyers"} whose first visit started here.
          </>
        )}
        {money.landed > 0 && (
          <>
            {" "}
            <span className="font-medium text-ink">{formatRate(money.rate)}</span> of the {formatCount(money.landed)} visitors who landed here bought.
          </>
        )}
              </span>
    </p>
  );
}

function GoalTable({ rows, visits, goalHref }: { rows: readonly PageGoalRow[]; visits: number; goalHref: (goalId: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.reached));
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="pb-2 text-left font-medium">Goal reached afterwards</th>
          <th className="w-20 pb-2 text-right font-medium">Visits</th>
          <th className="w-24 pb-2 text-right font-medium" title={`Out of the ${formatCount(visits)} visits that saw this page`}>
            Of its visits
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.goal.id} className="group">
            <td className="py-[3px] pr-3">
              <div className="relative h-8">
                <BarTrack percent={barPercent(r.reached, max)} />
                <div className="relative flex h-8 items-center gap-2 px-2.5 [&>svg]:size-[14px] [&>svg]:shrink-0 [&>svg]:text-muted">
                  <TargetIcon />
                  <Link href={goalHref(r.goal.id)} className="block min-w-0 truncate hover:underline" title={`Open ${r.goal.name}`}>
                    {r.goal.name}
                  </Link>
                </div>
              </div>
            </td>
            <td className="tabular text-right font-medium">{formatCount(r.reached)}</td>
            <td className="tabular text-right text-muted">{formatRate(r.rate)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
