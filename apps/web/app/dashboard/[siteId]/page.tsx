import Link from "next/link";
import { ActiveTimesCard } from "@/components/active-times-card";
import { BreakdownCard } from "@/components/breakdown-card";
import { EventsCard } from "@/components/events-card";
import { OverviewChart } from "@/components/overview-chart";
import { RangePicker } from "@/components/range-picker";
import { RefreshButton } from "@/components/refresh-button";
import { loadEventsReport } from "@/lib/dashboard/events";
import { firstValues } from "@/lib/dashboard/href";
import { selectTabs } from "@/lib/dashboard/panels";
import { revenueKpis } from "@/lib/revenue/kpis";
import { previousRange, resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getNoteStore } from "@/lib/notes";
import { getCurrentWorkspace } from "@/lib/auth";
import { getStatsSource, loadOverview, type AnalyticsStore } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SiteOverviewPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const range = resolveRange(query);
  const panels = selectTabs(query);
  const basePath = `/dashboard/${site.id}`;

  let overview: Awaited<ReturnType<typeof loadOverview>> | null = null;
  let events: Awaited<ReturnType<typeof loadEventsReport>> | null = null;
  let activeTimes: Awaited<ReturnType<AnalyticsStore["activeTimes"]>> | null = null;
  let notes: Awaited<ReturnType<ReturnType<typeof getNoteStore>["list"]>> = [];
  let revenue: ReturnType<typeof revenueKpis> = null;
  let error: string | null = null;
  try {
    const store = getStatsSource();
    let revenueNow, revenueBefore;
    [overview, events, activeTimes, revenueNow, revenueBefore] = await Promise.all([
      loadOverview(
        store,
        site.id,
        range,
        panels.map((p) => p.tab.dimension),
      ),
      loadEventsReport(store, site.id, range, { event: query.event, prop: query.prop }),
      store.activeTimes(site.id, new Date(), site.timezone),
      store.revenueSummary(site.id, range),
      store.revenueSummary(site.id, previousRange(range, new Date())),
      store.revenueSummary(site.id, range),
      store.revenueSummary(site.id, previousRange(range, new Date())),
    ]);
    revenue = revenueKpis(revenueNow, revenueBefore, overview.summary.visitors, overview.previous.visitors);
  } catch (e) {
    console.error("dashboard query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load analytics data. Check the server logs.";
  }
  try {
    // Notes are a bonus: if they cannot be read (for example the migration is not applied yet), the charts still show.
    const day = (t: number) => new Date(t).toISOString().slice(0, 10);
    notes = await getNoteStore().list(site.id, day(range.start.getTime()), day(range.end.getTime() - 1));
  } catch (e) {
    console.error("notes query failed", e);
  }
  const canEditNotes = (await getCurrentWorkspace()).role !== "viewer";
  const empty = overview && overview.summary.pageviews === 0 && overview.previous.pageviews === 0;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <RangePicker range={range} basePath={basePath} params={query} />
        <RefreshButton />
      </div>

      {empty && (
        <div className="mb-4 rounded-xl border border-accent/30 bg-accent/5 p-4 text-sm">
          <span className="font-medium">No pageviews from {site.domain} in this period.</span>{" "}
          <span className="text-muted">If you just added the site, paste the tracking script into your pages.</span>{" "}
          <Link href={`${basePath}/settings`} className="text-accent hover:underline">
            Get the install snippet
          </Link>
        </div>
      )}

      {error || !overview || !events || !activeTimes ? (
        <div role="alert" className="rounded-xl border border-line bg-surface-1 p-8 text-center text-sm text-critical">
          {error}
        </div>
      ) : (
        <div className="space-y-4">
          <OverviewChart
            series={overview.series}
            summary={overview.summary}
            previous={overview.previous}
            engagement={overview.engagement}
            previousEngagement={overview.previousEngagement}
            revenue={revenue}
            interval={range.interval}
            siteId={site.id}
            notes={notes.map((n) => ({ id: n.id, day: n.day, text: n.text }))}
            canEditNotes={canEditNotes}
            today={new Date().toISOString().slice(0, 10)}
          />
          <div className="grid gap-4 md:grid-cols-2">
            {panels.map(({ panel, tab }) => (
              <BreakdownCard key={panel.id} panel={panel} tab={tab} rows={overview.breakdowns[tab.dimension] ?? []} params={query} basePath={basePath} />
            ))}
            <EventsCard report={events} params={query} basePath={basePath} />
          </div>
          <ActiveTimesCard data={activeTimes} />
        </div>
      )}
    </>
  );
}
