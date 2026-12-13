import { BusySites } from "@/components/admin/busy-sites";
import { DailyBars } from "@/components/admin/daily-bars";
import { PlanUseList } from "@/components/admin/plan-use";
import { WaitingSites } from "@/components/admin/waiting-sites";
import { BoltIcon, ChartIcon, GlobeIcon, PeopleIcon, PulseIcon, TargetIcon } from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { requireAdmin } from "@/lib/admin/server";
import {
  USAGE_DAYS,
  busiestSites,
  dailySeries,
  planUse,
  sitesWithoutData,
  usageSummary,
} from "@/lib/admin/usage";
import { formatCount } from "@/lib/format";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { viewerClock } from "@/lib/viewer-clock-server";
import { loadUsage } from "../admin-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usage · Admin · LogBeam" };

export default async function UsagePage() {
  await requireAdmin();
  const now = new Date();
  const [{ sites, traffic, days, accounts }, clock] = await Promise.all([loadUsage(now), viewerClock("UTC")]);
  const plans = planUse(accounts, now);
  const sum = usageSummary({ days, traffic, sites, plans, now });
  const series = dailySeries(days, USAGE_DAYS, now);
  const busy = busiestSites(traffic, sites, 20);
  const waiting = sitesWithoutData(traffic, sites);
  const remote = remoteIconsEnabled();
  const month = now.toLocaleString("en", { month: "long", timeZone: "UTC" });

  return (
    <>
      <PageHeader title="Usage">
        What every site is counting, across all accounts. Events here are the ones plans are billed for, so add-on
        measurements are left out.
      </PageHeader>

      <KpiStrip columns={6} standalone className="mb-4">
        <Kpi label="Events, 30 days" icon={<PulseIcon />} value={formatCount(sum.events)} change={sum.eventsChange} hint="Against the 30 days before" />
        <Kpi label="Visitors, 30 days" icon={<PeopleIcon />} value={formatCount(sum.visitors)} change={null} hint="Added up site by site" />
        <Kpi label="Month on pace for" icon={<ChartIcon />} value={formatCount(sum.monthOnPace)} change={null} hint={`${sum.monthSoFar.toLocaleString("en")} events so far this month`} />
        <Kpi label="Sites" icon={<GlobeIcon />} value={sum.sites.toLocaleString("en")} change={null} hint={sum.sitesThisWeek ? `${sum.sitesThisWeek} added this week` : "None added this week"} />
        <Kpi label="Counting today" icon={<BoltIcon />} value={sum.countingToday.toLocaleString("en")} change={null} hint={`${sum.waiting} with no events in 30 days`} />
        <Kpi label="Near their limit" icon={<TargetIcon />} value={sum.nearLimit.toLocaleString("en")} change={null} hint={sum.overLimit ? `${sum.overLimit} already over` : "None over this month"} />
      </KpiStrip>

      <section className="card mb-6 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-base font-semibold tracking-tight">Events per day, last 30 days</h2>
          <p className="tabular text-xs text-muted">{sum.events.toLocaleString("en")} in all</p>
        </div>
        <DailyBars series={series} noun={["event", "events"]} />
      </section>

      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-base font-semibold tracking-tight">Busiest sites, last 30 days</h2>
        <p className="text-xs text-muted">{busy.length ? `Top ${busy.length} of ${sum.sites}` : ""}</p>
      </div>
      <div className="mb-6">
        <BusySites rows={busy} timeZone={clock.zone} remote={remote} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Plan use in {month}</h2>
            <p className="text-xs text-muted">Fullest first</p>
          </div>
          <PlanUseList rows={plans.slice(0, 8)} />
        </section>
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-semibold tracking-tight">No events in 30 days</h2>
            <p className="text-xs text-muted">{waiting.length ? `${waiting.length} sites, newest first` : ""}</p>
          </div>
          <WaitingSites sites={waiting} timeZone={clock.zone} remote={remote} />
        </section>
      </div>
    </>
  );
}
