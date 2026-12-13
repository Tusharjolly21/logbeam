import { AdminToolbar } from "@/components/admin/admin-toolbar";
import { WaitlistTable } from "@/components/admin/waitlist-table";
import {
  CheckIcon,
  DownloadIcon,
  InboxIcon,
  LinkIcon,
  NewPersonIcon,
} from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { requireAdmin } from "@/lib/admin/server";
import {
  filterWaitlist,
  WAITLIST_FILTERS,
  waitlistTotals,
} from "@/lib/admin/waitlist";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { viewerClock } from "@/lib/viewer-clock-server";
import { loadWaitlist } from "../admin-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Waitlist · Admin · LogBeam" };

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = firstValues(await searchParams);
  const now = new Date();
  const [{ all, shown, query, filter }, clock] = await Promise.all([
    loadWaitlist(params),
    viewerClock("UTC"),
  ]);
  const totals = waitlistTotals(all, now);
  const counts = WAITLIST_FILTERS.map((f) => ({
    ...f,
    count: filterWaitlist(all, query, f.key).length,
  }));
  const top = totals.topSource;

  return (
    <>
      <PageHeader
        title="Waitlist"
        actions={
          <a
            href={hrefWith("/admin/waitlist/export", params, {})}
            download
            className="btn h-9 gap-1.5 !px-3 text-sm"
            title="Download the list shown as a CSV file"
          >
            <DownloadIcon />
            CSV
          </a>
        }
      >
        People who asked to hear when LogBeam opened. Sign-up is open now, so
        the list no longer grows from the website.
      </PageHeader>

      <KpiStrip columns={4} standalone className="mb-6">
        <Kpi
          label="On the list"
          icon={<InboxIcon />}
          value={totals.entries.toLocaleString("en")}
          change={null}
        />
        <Kpi
          label="Joined this week"
          icon={<NewPersonIcon />}
          value={totals.thisWeek.toLocaleString("en")}
          change={null}
          hint="Last 7 days"
        />
        <Kpi
          label="Made an account"
          icon={<CheckIcon />}
          value={totals.converted.toLocaleString("en")}
          change={null}
          hint={
            totals.entries
              ? `${Math.round((totals.converted / totals.entries) * 100)}% of the list`
              : undefined
          }
        />
        <Kpi
          label="Top page"
          icon={<LinkIcon />}
          value={top ? (top.source === "/" ? "Home" : top.source) : "–"}
          change={null}
          hint={top ? `${top.count} joined from here` : undefined}
        />
      </KpiStrip>

      <AdminToolbar
        basePath="/admin/waitlist"
        params={params}
        query={query}
        placeholder="Search email or page"
        filters={counts}
        filter={filter}
      />
      <WaitlistTable
        rows={shown}
        timeZone={clock.zone}
        searching={query.trim() !== "" || filter !== "all"}
      />
    </>
  );
}
