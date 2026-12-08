import { notFound } from "next/navigation";
import { ErrorPanel } from "@/components/card";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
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
import { localDayKey } from "@/lib/timezone";
import { EyeIcon } from "@/components/icons";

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
  const range = resolveRange(query, new Date(), site.timezone);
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
    <>
      <header className="sticky top-0 z-30 border-b border-line/70 bg-[var(--header-bg)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo href="/" collapse />
            <span className="hidden select-none text-line-strong sm:inline" aria-hidden>
              /
            </span>
            <h1 className="truncate text-sm font-medium">{site.name}</h1>
            <span className="chip shrink-0">
              <EyeIcon width={13} height={13} />
              Shared, read-only
            </span>
          </div>
          <ThemeToggle />
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      <div className="mb-5">
        <RangePicker range={range} basePath={basePath} params={query} />
      </div>
      {!data ? (
        <ErrorPanel>Could not load analytics data right now. Try again in a moment.</ErrorPanel>
      ) : (
        <div className="space-y-5">
          <OverviewChart
            series={data[0].series}
            summary={data[0].summary}
            previous={data[0].previous}
            engagement={data[0].engagement}
            previousEngagement={data[0].previousEngagement}
            interval={range.interval}
            siteId={site.id}
            today={localDayKey(new Date().toISOString(), site.timezone)}
            timeZone={site.timezone}
          />
          <div className="grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
            {panels.map(({ panel, tab }) => (
              <BreakdownCard key={panel.id} panel={panel} tab={tab} rows={data[0].breakdowns[tab.dimension] ?? []} params={query} basePath={basePath} />
            ))}
            <EventsCard report={data[1]} params={query} basePath={basePath} />
          </div>
          <ActiveTimesCard data={data[2]} />
        </div>
      )}
      </div>
    </>
  );
}
