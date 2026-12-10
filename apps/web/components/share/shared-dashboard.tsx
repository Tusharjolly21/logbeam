import type { ShareCard, Site } from "@logbeam/sites";
import { ActiveTimesCard } from "@/components/active-times-card";
import { BreakdownCard } from "@/components/breakdown-card";
import { ErrorPanel } from "@/components/card";
import { EventsCard } from "@/components/events-card";
import { OverviewChart } from "@/components/overview-chart";
import { RangeMenu } from "@/components/range-menu";
import { loadEventsReport } from "@/lib/dashboard/events";
import { selectTabs } from "@/lib/dashboard/panels";
import { PRESETS, resolveRange, type DateRange } from "@/lib/range";
import { ShareHero } from "./share-hero";
import { visiblePanels } from "@/lib/share-access";
import { getStatsSource, loadOverview } from "@/lib/stats";
import { localDayKey } from "@/lib/timezone";

const rangeLabel = (preset: DateRange["preset"]) => PRESETS.find((p) => p.value === preset)?.label ?? "This period";

/**
 * A site's overview as its share link shows it: only the cards the owner left on, and only their data is read.
 * Read-only, no account, nothing about single visitors. Used by the public page and the embed.
 */
export async function SharedDashboard({ site, cards, query, basePath, hero = false }: { site: Site; cards: readonly ShareCard[]; query: Record<string, string | undefined>; basePath: string; /** The big site header with the globe (the full page, not the embed). */ hero?: boolean }) {
  const on = new Set(cards);
  const range = resolveRange(query, new Date(), site.timezone);
  const panels = visiblePanels(cards, selectTabs(query));
  const store = getStatsSource();
  let data;
  try {
    const [overview, events, active] = await Promise.all([
      on.has("chart") || panels.length > 0 ? loadOverview(store, site.id, range, panels.map((p) => p.tab.dimension)) : null,
      on.has("events") ? loadEventsReport(store, site.id, range, { event: query.event, prop: query.prop }) : null,
      on.has("active_times") ? store.activeTimes(site.id, new Date(), site.timezone) : null,
    ]);
    data = { overview, events, active };
  } catch (e) {
    console.error("shared overview query failed", e);
    return <ErrorPanel>Could not load analytics data right now. Try again in a moment.</ErrorPanel>;
  }
  const { overview, events, active } = data;
  const grid = panels.length + (events ? 1 : 0);
  return (
    <div className="space-y-5">
      {hero && (
        <ShareHero
          name={site.name}
          domain={site.domain}
          visitors={on.has("chart") && overview ? overview.summary.visitors : null}
          rangeLabel={rangeLabel(range.preset)}
          countries={on.has("countries") && overview ? (overview.breakdowns.country ?? []).map((r) => ({ country: r.key, visitors: r.visitors })) : null}
        />
      )}
      {(on.has("chart") || grid > 0) && (
        <div className="flex justify-end">
          <RangeMenu range={range} basePath={basePath} params={query} />
        </div>
      )}
      {on.has("chart") && overview && (
        <OverviewChart
          series={overview.series}
          summary={overview.summary}
          previous={overview.previous}
          engagement={overview.engagement}
          previousEngagement={overview.previousEngagement}
          interval={range.interval}
          siteId={site.id}
          today={localDayKey(new Date().toISOString(), site.timezone)}
          timeZone={site.timezone}
        />
      )}
      {grid > 0 && (
        <div className="grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
          {overview &&
            panels.map(({ panel, tab }) => <BreakdownCard key={panel.id} panel={panel} tab={tab} rows={overview.breakdowns[tab.dimension] ?? []} totalVisitors={overview.summary.visitors} params={query} basePath={basePath} siteDomain={site.domain} />)}
          {events && <EventsCard report={events} params={query} basePath={basePath} />}
        </div>
      )}
      {active && <ActiveTimesCard data={active} />}
    </div>
  );
}
