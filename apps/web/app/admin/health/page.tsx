import { IncidentsTable, FixedList } from "@/components/admin/incidents-table";
import { JobList } from "@/components/admin/job-list";
import { SignalList } from "@/components/admin/signal-list";
import { AlertIcon, BanIcon, CheckIcon, MailIcon, PulseIcon, ServerIcon } from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { healthSummary, incidentView, jobRows, problemSignals } from "@/lib/admin/health";
import { requireAdmin } from "@/lib/admin/server";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { viewerClock } from "@/lib/viewer-clock-server";
import { loadHealth } from "../admin-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "System health · Admin · LogBeam" };

export default async function HealthPage() {
  await requireAdmin();
  const now = new Date();
  const [data, clock] = await Promise.all([loadHealth(now), viewerClock("UTC")]);
  const incidents = data.incidents.map(incidentView);
  const open = incidents.filter((i) => i.open);
  const fixed = incidents.filter((i) => !i.open);
  const signals = problemSignals(data.signals);
  const jobs = jobRows(data.jobs, now);
  const sum = healthSummary(incidents, signals, jobs, now);
  const remote = remoteIconsEnabled();

  return (
    <>
      <PageHeader title="System health">
        Customers&apos; sites that stopped counting or are turning visits away, what the collector refused, and the newest
        thing each background job did. Owners get an email about their own site&apos;s problems automatically.
      </PageHeader>

      <KpiStrip columns={6} standalone className="mb-4">
        <Kpi label="Sites with a problem" icon={<AlertIcon />} value={sum.open.toLocaleString("en")} change={null} />
        <Kpi label="Stopped counting" icon={<PulseIcon />} value={sum.stopped.toLocaleString("en")} change={null} />
        <Kpi label="Turning visits away" icon={<BanIcon />} value={sum.refused.toLocaleString("en")} change={null} />
        <Kpi label="Owner not told yet" icon={<MailIcon />} value={sum.notEmailed.toLocaleString("en")} change={null} />
        <Kpi label="Fixed, 7 days" icon={<CheckIcon />} value={sum.fixed.toLocaleString("en")} change={null} />
        <Kpi label="Jobs needing a look" icon={<ServerIcon />} value={sum.jobsNeedingLook.toLocaleString("en")} change={null} />
      </KpiStrip>

      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-base font-semibold tracking-tight">Problems now</h2>
        <p className="text-xs text-muted">{open.length ? "Newest first" : ""}</p>
      </div>
      <div className="mb-6">
        <IncidentsTable rows={open} timeZone={clock.zone} remote={remote} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Background jobs</h2>
            <p className="text-xs text-muted">Newest thing each did</p>
          </div>
          <JobList rows={jobs} timeZone={clock.zone} />
        </section>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <section className="card p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-base font-semibold tracking-tight">Turned away, last 7 days</h2>
              <p className="text-xs text-muted">{signals.length ? `${sum.signalsToday} in the last day` : ""}</p>
            </div>
            <SignalList rows={signals} timeZone={clock.zone} remote={remote} />
          </section>
          <section className="card p-5">
            <h2 className="font-display text-base font-semibold tracking-tight">Fixed, last 7 days</h2>
            <FixedList rows={fixed} timeZone={clock.zone} remote={remote} />
          </section>
        </div>
      </div>
    </>
  );
}
