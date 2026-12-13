import Link from "next/link";
import { AttentionList } from "@/components/admin/attention-list";
import { FunnelSteps } from "@/components/admin/funnel-steps";
import { PersonRow } from "@/components/admin/person-row";
import { PlanPill } from "@/components/admin/plan-pill";
import { CardIcon, CoinIcon, GlobeIcon, NewPersonIcon, PeopleIcon, PulseIcon } from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { accountTotals, changePercent } from "@/lib/admin/accounts";
import { attention, signupFunnel } from "@/lib/admin/overview";
import { revenueSummary, usd } from "@/lib/admin/revenue";
import { requireAdmin } from "@/lib/admin/server";
import { formatCount, formatShortDateTime } from "@/lib/format";
import { viewerClock } from "@/lib/viewer-clock-server";
import { loadAccounts, loadRevenue } from "./admin-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview · Admin · LogBeam" };

function CardHead({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>
      {href && (
        <Link href={href} className="text-xs text-muted hover:text-ink hover:underline">
          {link}
        </Link>
      )}
    </div>
  );
}

export default async function AdminOverview() {
  await requireAdmin();
  const now = new Date();
  const [{ all }, { subs, rows }, clock] = await Promise.all([loadAccounts({}, now), loadRevenue(now), viewerClock("UTC")]);
  const totals = accountTotals(all, now);
  const money = revenueSummary(rows, subs, now);
  const events = all.reduce((n, a) => n + (a.eventsThisMonth ?? 0), 0);
  const sites = all.reduce((n, a) => n + a.siteCount, 0);
  const items = attention(all, rows, now);
  const latest = [...rows].slice(0, 6);

  return (
    <>
      <PageHeader title="Overview">LogBeam at a glance: who signed up, who pays, and what needs a look. Only you can see this.</PageHeader>

      <KpiStrip columns={6} standalone className="mb-4">
        <Kpi label="Accounts" icon={<PeopleIcon />} value={totals.accounts.toLocaleString("en")} change={null} />
        <Kpi label="New this week" icon={<NewPersonIcon />} value={totals.newThisWeek.toLocaleString("en")} change={changePercent(totals.newThisWeek, totals.newLastWeek)} before={totals.newLastWeek ? String(totals.newLastWeek) : null} />
        <Kpi label="Monthly revenue" icon={<CoinIcon />} value={usd(money.mrrCents)} change={null} hint="At list prices in US dollars" />
        <Kpi label="Paying" icon={<CardIcon />} value={money.paying.toLocaleString("en")} change={null} hint={money.trials ? `${money.trials} more in free trial` : undefined} />
        <Kpi label="Sites" icon={<GlobeIcon />} value={sites.toLocaleString("en")} change={null} />
        <Kpi label="Events this month" icon={<PulseIcon />} value={formatCount(events)} change={null} hint="Every workspace, as last counted (hourly)" />
      </KpiStrip>

      <div className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <CardHead title="Needs a look" />
          <AttentionList items={items} />
        </section>
        <section className="card p-5">
          <CardHead title="From sign-up to paying" href="/admin/accounts" link="All accounts" />
          <FunnelSteps steps={signupFunnel(all)} />
        </section>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <CardHead title="Latest sign-ups" href="/admin/accounts" link="See all" />
          {all.length ? (
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {all.slice(0, 6).map((a) => (
                <PersonRow key={a.id} seed={a.id} title={a.name ?? a.email} line={`${a.name ? `${a.email} · ` : ""}${formatShortDateTime(a.joinedAt, clock.zone)}`} end={<PlanPill plan={a.plan} align="end" />} />
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">No one has signed up yet.</p>
          )}
        </section>
        <section className="card p-5">
          <CardHead title="Latest billing changes" href="/admin/revenue" link="Revenue" />
          {latest.length ? (
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {latest.map((r) => (
                <PersonRow key={r.workspaceId} seed={r.ownerId ?? r.workspaceId} title={r.email ?? r.workspaceName} line={`${r.plan.label}${r.plan.detail ? ` · ${r.plan.detail}` : ""}`} end={<span className="text-xs text-muted">{formatShortDateTime(r.lastEventAt, clock.zone)}</span>} />
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">No plan has started yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
