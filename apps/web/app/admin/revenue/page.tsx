import { DEFAULT_CATALOG } from "@logbeam/billing";
import { PlanMix } from "@/components/admin/plan-mix";
import { RevenueTable } from "@/components/admin/revenue-table";
import { CardIcon, CoinIcon, ExternalIcon, ReturnIcon, TargetIcon, TimerIcon, ChartIcon } from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { atRisk, planMix, revenueSummary, trialsBySoonest, usd } from "@/lib/admin/revenue";
import { requireAdmin } from "@/lib/admin/server";
import { viewerClock } from "@/lib/viewer-clock-server";
import { loadRevenue } from "../admin-data";
import { SELLER } from "@/lib/marketing/merchant";

export const dynamic = "force-dynamic";
export const metadata = { title: "Revenue · Admin · LogBeam" };


export default async function RevenuePage() {
  await requireAdmin();
  const now = new Date();
  const [{ subs, rows }, clock] = await Promise.all([loadRevenue(now), viewerClock("UTC")]);
  const sum = revenueSummary(rows, subs, now);
  const mix = planMix(rows, subs, DEFAULT_CATALOG);
  const risk = atRisk(rows);
  const trials = trialsBySoonest(rows);
  const conversion = sum.trialToPaid;

  return (
    <>
      <PageHeader
        title="Revenue"
        actions={
          <a href={SELLER.dashboardUrl} target="_blank" rel="noreferrer" className="btn h-9 gap-1.5 !px-3 text-sm">
            {/* The seller's dashboard for LogBeam's own account: real payouts, refunds and invoices live there. */}
            Payouts in {SELLER.name}
            <ExternalIcon width={13} height={13} />
          </a>
        }
      >
        What your plans bring in, at list prices in US dollars. People paying in another currency pay their local price, so payouts differ a little.
      </PageHeader>

      <KpiStrip columns={6} standalone className="mb-4">
        <Kpi label="Monthly revenue" icon={<CoinIcon />} value={usd(sum.mrrCents)} change={null} hint="Paying plans, a yearly plan counted as a twelfth a month" />
        <Kpi label="A year at this pace" icon={<ChartIcon />} value={usd(sum.arrCents)} change={null} hint="Monthly revenue x 12" />
        <Kpi label="Paying" icon={<CardIcon />} value={sum.paying.toLocaleString("en")} change={null} hint={sum.paying ? `${usd(sum.averageCents)} a month on average` : undefined} />
        <Kpi label="In free trial" icon={<TimerIcon />} value={sum.trials.toLocaleString("en")} change={null} hint={sum.trials ? `${usd(sum.trialMrrCents)} a month if all of them pay` : undefined} />
        <Kpi label="Trial to paid" icon={<TargetIcon />} value={conversion ? `${Math.round(conversion.rate * 100)}%` : "–"} change={null} hint={conversion ? `${conversion.converted} of ${conversion.ended} finished trials pay` : "No trial has finished yet"} />
        <Kpi label="At risk" icon={<ReturnIcon />} value={usd(sum.atRiskCents)} change={null} hint={`${sum.failing} failing, ${sum.cancelling} not renewing`} />
      </KpiStrip>

      <div className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Plans</h2>
            <p className="text-xs text-muted">{sum.free ? `${sum.free} on a free plan from LogBeam, not counted` : "Revenue per plan"}</p>
          </div>
          <PlanMix rows={mix} />
        </section>
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Trials, first charge soonest</h2>
            <p className="text-xs text-muted">{sum.trialsEndingThisWeek ? `${sum.trialsEndingThisWeek} this week` : "None this week"}</p>
          </div>
          {trials.length ? (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {trials.slice(0, 6).map((r) => (
                <li key={r.workspaceId} className="flex min-w-0 items-center gap-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.email ?? r.workspaceName}</span>
                    <span className="block truncate text-xs text-muted">{r.plan.label}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xs font-medium">{r.plan.detail}</span>
                    <span className="tabular block text-xs text-muted">{usd(r.listMonthlyCents)} a month</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">No one is in a free trial right now.</p>
          )}
        </section>
      </div>

      {risk.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-medium">At risk · failing payments and plans that will not renew</h2>
          <RevenueTable rows={risk} timeZone={clock.zone} empty="Nothing at risk" />
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-medium">Every plan · latest change first</h2>
        <RevenueTable rows={rows} timeZone={clock.zone} empty="No workspace has a plan yet" />
      </section>
    </>
  );
}
