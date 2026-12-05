import { notFound } from "next/navigation";
import { ActiveTimesCard } from "@/components/active-times-card";
import { BreakdownCard } from "@/components/breakdown-card";
import { EventsCard } from "@/components/events-card";
import { OverviewChart } from "@/components/overview-chart";
import { RangePicker } from "@/components/range-picker";
import { loadEventsReport } from "@/lib/dashboard/events";
import { firstValues } from "@/lib/dashboard/href";
import { selectTabs } from "@/lib/dashboard/panels";
import { resolveRange } from "@/lib/range";
import { shareLinks } from "@/lib/share-links";
import { getStatsSource, loadOverview } from "@/lib/stats";

export const dynamic = "force-dynamic";
// The link is a secret: keep it out of search results and out of Referer headers sent to other sites.
export const metadata = { title: "Shared analytics · LogBeam", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** The site's overview for anyone with its share link: read-only, no account, nothing about single visitors. */
export default async function SharedOverviewPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Search }) {
  const { token } = await params;
  const site = await shareLinks().resolve(token);
  if (!site) notFound();
  const query = firstValues(await searchParams);
  const range = resolveRange(query);
  const panels = selectTabs(query);
  const basePath = `/share/${token}`;

  let data: [Awaited<ReturnType<typeof loadOverview>>, Awaited<ReturnType<typeof loadEventsReport>>, Awaited<ReturnType<ReturnType<typeof getStatsSource>["activeTimes"]>>] | null = null;
  try {
    const store = getStatsSource();
    data = await Promise.all([
      loadOverview(store, site.id, range, panels.map((p) => p.tab.dimension)),
      loadEventsReport(store, site.id, range, { event: query.event, prop: query.prop }),
      store.activeTimes(site.id, new Date(), site.timezone),
    ]);
  } catch (e) {
    console.error("shared overview query failed", e);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-lg font-semibold tracking-tight">LogBeam</span>
          <span className="text-muted">/</span>
          <h1 className="truncate text-lg font-medium">{site.name}</h1>
          <span className="rounded bg-surface-1 px-1.5 py-0.5 text-xs font-medium text-muted ring-1 ring-line">Shared, read-only</span>
        </div>
      </header>
      <div className="mb-4">
        <RangePicker range={range} basePath={basePath} params={query} />
      </div>
      {!data ? (
        <div role="alert" className="rounded-xl border border-line bg-surface-1 p-8 text-center text-sm text-critical">
          Could not load analytics data right now. Try again in a moment.
        </div>
      ) : (
        <div className="space-y-4">
          <OverviewChart
            series={data[0].series}
            summary={data[0].summary}
            previous={data[0].previous}
            engagement={data[0].engagement}
            previousEngagement={data[0].previousEngagement}
            interval={range.interval}
            siteId={site.id}
            today={new Date().toISOString().slice(0, 10)}
          />
          <div className="grid gap-4 md:grid-cols-2">
            {panels.map(({ panel, tab }) => (
              <BreakdownCard key={panel.id} panel={panel} tab={tab} rows={data[0].breakdowns[tab.dimension] ?? []} params={query} basePath={basePath} />
            ))}
            <EventsCard report={data[1]} params={query} basePath={basePath} />
          </div>
          <ActiveTimesCard data={data[2]} />
        </div>
      )}
    </div>
  );
}
