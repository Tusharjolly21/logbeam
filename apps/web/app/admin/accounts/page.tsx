import { AccountsTable } from "@/components/admin/accounts-table";
import { AdminToolbar } from "@/components/admin/admin-toolbar";
import { DailyBars } from "@/components/admin/daily-bars";
import {
  CardIcon,
  CheckIcon,
  DownloadIcon,
  MailIcon,
  NewPersonIcon,
  PeopleIcon,
  PulseIcon,
  TimerIcon,
} from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { PageHeader } from "@/components/shell/page-header";
import {
  ACCOUNT_FILTERS,
  accountTotals,
  changePercent,
  filterAccounts,
  signupsPerDay,
} from "@/lib/admin/accounts";
import { requireAdmin } from "@/lib/admin/server";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { viewerClock } from "@/lib/viewer-clock-server";
import { loadAccounts } from "../admin-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accounts · Admin · LogBeam" };

const DAYS = 30;

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = firstValues(await searchParams);
  const now = new Date();
  const [{ all, shown, query, filter }, clock] = await Promise.all([
    loadAccounts(params, now),
    viewerClock("UTC"),
  ]);
  const totals = accountTotals(all, now);
  const series = signupsPerDay(all, DAYS, now);
  const inWindow = series.reduce((n, p) => n + p.count, 0);
  const counts = ACCOUNT_FILTERS.map((f) => ({
    ...f,
    count: filterAccounts(all, query, f.key).length,
  }));
  const pct = (n: number) =>
    totals.accounts
      ? `${Math.round((n / totals.accounts) * 100)}% of accounts`
      : undefined;

  return (
    <>
      <PageHeader
        title="Accounts"
        actions={
          <a
            href={hrefWith("/admin/accounts/export", params, {})}
            download
            className="btn h-9 gap-1.5 !px-3 text-sm"
            title="Download the accounts shown as a CSV file"
          >
            <DownloadIcon />
            CSV
          </a>
        }
      >
        Everyone who made a LogBeam account, newest first. Only you can see this
        page.
      </PageHeader>

      <KpiStrip columns={6} standalone className="mb-4">
        <Kpi
          label="Accounts"
          icon={<PeopleIcon />}
          value={totals.accounts.toLocaleString("en")}
          change={null}
        />
        <Kpi
          label="New this week"
          icon={<NewPersonIcon />}
          value={totals.newThisWeek.toLocaleString("en")}
          change={changePercent(totals.newThisWeek, totals.newLastWeek)}
          before={totals.newLastWeek ? String(totals.newLastWeek) : null}
          hint="Last 7 days, against the 7 days before"
        />
        <Kpi
          label="Paying"
          icon={<CardIcon />}
          value={totals.paying.toLocaleString("en")}
          change={null}
          hint={pct(totals.paying)}
        />
        <Kpi
          label="In free trial"
          icon={<TimerIcon />}
          value={totals.trial.toLocaleString("en")}
          change={null}
          hint="Card on file, not charged yet"
        />
        <Kpi
          label="Email confirmed"
          icon={<MailIcon />}
          value={totals.confirmed.toLocaleString("en")}
          change={null}
          hint={pct(totals.confirmed)}
        />
        <Kpi
          label="Signed in this week"
          icon={<PulseIcon />}
          value={totals.activeThisWeek.toLocaleString("en")}
          change={null}
          hint="Opened a sign-in in the last 7 days"
        />
      </KpiStrip>

      <section className="card mb-6 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="font-display text-base font-semibold tracking-tight">
            Sign-ups, last {DAYS} days
          </h2>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <CheckIcon width={12} height={12} aria-hidden />
            {inWindow.toLocaleString("en")} new{" "}
            {inWindow === 1 ? "account" : "accounts"} in {DAYS} days
          </p>
        </div>
        <DailyBars series={series} noun={["Sign-up", "Sign-ups"]} />
      </section>

      <AdminToolbar
        basePath="/admin/accounts"
        params={params}
        query={query}
        placeholder="Search accounts or sites"
        filters={counts}
        filter={filter}
      />
      <AccountsTable
        rows={shown}
        timeZone={clock.zone}
        remoteIcons={remoteIconsEnabled()}
        searching={query.trim() !== "" || filter !== "all"}
      />
    </>
  );
}
