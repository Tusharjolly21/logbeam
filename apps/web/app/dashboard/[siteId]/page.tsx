import { ErrorPanel, Notice } from "@/components/card";
import { ActiveTimesCard } from "@/components/active-times-card";
import { BreakdownCard } from "@/components/breakdown-card";
import { BreakdownDetails } from "@/components/breakdown-details";
import { CARD_LIMIT, DETAILS_LIMIT, parseDetails } from "@/lib/dashboard/details";
import { EventDrawer } from "@/components/event-drawer";
import { EventsCard } from "@/components/events-card";
import { eventsSetup } from "@/lib/install/setup-props";
import { ScrollDepthCard } from "@/components/scroll-depth-card";
import type { ScrollReport } from "@/lib/stats/scroll";
import { FilterBar } from "@/components/filter-bar";
import { FilterChips } from "@/components/filter-chips";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { filterSuggestions } from "@/lib/dashboard/add-filter";
import { getSegmentStore, type Segment } from "@/lib/segments";
import { OverviewChart } from "@/components/overview-chart";
import { ChangeInsight } from "@/components/change-insight";
import { loadExplanation } from "@/lib/insights/load";
import type { Explanation } from "@/lib/insights/explain";
import { comparedWith } from "@/lib/insights/period";
import { ThingsToKnow } from "@/components/things-to-know";
import { loadHighlights, type Highlights } from "@/lib/highlights/load";
import { periodWords } from "@/lib/highlights/text";
import { memoizeReads } from "@/lib/stats/memo";
import { RangeMenu } from "@/components/range-menu";
import { CompareToggle } from "@/components/compare-toggle";
import { loadComparison, parseCompare, type Comparison } from "@/lib/stats/compare";
import { rangeLabel } from "@/lib/range-label";
import { PageHeader } from "@/components/shell/page-header";
import { ShareCardButton, type ShareCardProps } from "@/components/share/share-card-button";
import { CardColumns, type ColumnCard } from "@/components/card-columns";
import { RefreshButton } from "@/components/refresh-button";
import { DownloadIcon } from "@/components/icons";
import { exportHref } from "@/lib/export/link";
import { pageReportHref } from "@/lib/pages/href";
import { loadLandingMoney, type LandingMoney } from "@/lib/revenue/landing";
import { loadEventsReport } from "@/lib/dashboard/events";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { selectTabs } from "@/lib/dashboard/panels";
import { revenueKpis } from "@/lib/revenue/kpis";
import { loadRevenueComparison } from "@/lib/revenue/load";
import { chartRevenue as toChartRevenue, loadChartPurchases, type ChartRevenue } from "@/lib/revenue/chart";
import { buckets, intervalChoices, intervalsFor, previousRange, resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { localDayKey } from "@/lib/timezone";
import { zoneSummary } from "@/lib/timezone-names";
import { getNoteStore } from "@/lib/notes";
import { getStatsSource, loadOverview, parseFilters, type AnalyticsStore } from "@/lib/stats";
import { InstallPanel } from "@/components/install/install-panel";
import { SectionTitle } from "@/components/section-title";
import { PulseIcon } from "@/components/icons";
import { readFirstEventAt, readInstallStatus, readLastSeen } from "@/lib/install-status";
import { emptyReport } from "@/lib/dashboard/last-seen";
import { installSiteProps } from "@/lib/install/panel-props";
import { installPath } from "@/lib/install/paths";
import { readFeatureMarks } from "@/lib/install/read-feature-marks";
import { suggestedFeatures } from "@/lib/install/feature-marks";
import type { EventDetail, Row } from "@/lib/stats/types";
import type { ReturningSplit } from "@/lib/stats/returning";
import { ReturningCard } from "@/components/returning/returning-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SiteOverviewPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const query = firstValues(await searchParams);
  const range = resolveRange(query, new Date(), site.timezone);
  const panels = selectTabs(query);
  const filters = parseFilters(query);
  // ?event_detail=<name> opens the event drawer. Longer names than the collector accepts cannot match.
  // ?details=<dimension> opens the full list of one report card.
  const details = parseDetails(query);
  // ?compare=previous draws last period behind this one and marks every report row as up, down or new.
  const compareMode = parseCompare(query);
  const eventName = query.event_detail && query.event_detail.length <= 100 ? query.event_detail : null;
  const basePath = `/dashboard/${site.id}`;
  // A page in the Pages card or its full list opens that page's own report.
  const openPage = (path: string) => pageReportHref(site.id, path, query, "overview");
  // Every card's share button: the picture shows the whole site over the page's period.
  const shareBase: Omit<ShareCardProps, "card" | "dimension" | "title"> = {
    siteId: site.id,
    domain: site.domain,
    rangeLabel: rangeLabel(range),
    range: { range: query.range, from: query.from, to: query.to },
  };

  let overview: Awaited<ReturnType<typeof loadOverview>> | null = null;
  let events: Awaited<ReturnType<typeof loadEventsReport>> | null = null;
  let activeTimes: Awaited<ReturnType<AnalyticsStore["activeTimes"]>> | null = null;
  let notes: Awaited<ReturnType<ReturnType<typeof getNoteStore>["list"]>> = [];
  let revenue: ReturnType<typeof revenueKpis> = null;
  let chartRevenue: ChartRevenue | null = null;
  let landing: { currency: string; byPage: Map<string, LandingMoney> } | null = null;
  let eventDetail: EventDetail | null = null;
  let detailRows: Row[] | null = null;
  let scroll: ScrollReport | null = null;
  let explanation: Explanation | null = null;
  let comparison: Comparison | null = null;
  let returning: ReturningSplit | null = null;
  let highlights: Highlights | null = null;
  let error: string | null = null;
  const now = new Date();
  const previous = previousRange(range, now);
  // When counting began: read early, since "Things to know" needs it to tell a real change from "not counted yet".
  const firstEventLoad = readFirstEventAt(site.id);
  try {
    // "Things to know" and "Why did it change?" read many of the same rows: each is queried once.
    const store = memoizeReads(getStatsSource());
    let revenueSummaries;
    let chartPurchases;
    const revenueLoad = loadRevenueComparison(store, site.id, range, now);
    // Purchases on the chart are a bonus, and like the revenue tiles they are left out while filtering.
    const chartLoad = revenueLoad
      .then((r) => (filters.length === 0 && r.current.currency ? loadChartPurchases(store, site.id, range, r.current.currency) : null))
      .catch((e) => {
        console.error("chart purchases query failed", e);
        return null;
      });
    // Revenue per landing page is a bonus for the Entry pages tab, left out while filtering like the revenue tiles.
    const landingLoad = revenueLoad
      .then(async (r) => {
        const currency = r.current.currency;
        if (filters.length > 0 || !currency || !panels.some((p) => p.tab.dimension === "entry_page")) return null;
        return { currency, byPage: await loadLandingMoney(store, site.id, range, currency) };
      })
      .catch((e) => {
        console.error("landing page revenue query failed", e);
        return null;
      });
    [overview, events, activeTimes, revenueSummaries, eventDetail, detailRows, scroll, explanation, comparison, chartPurchases, returning, landing, highlights] = await Promise.all([
      loadOverview(
        store,
        site.id,
        range,
        panels.map((p) => p.tab.dimension),
        // One extra row tells each card whether "View all" has more to show.
        CARD_LIMIT + 1,
        now,
        filters,
      ),
      loadEventsReport(store, site.id, range, { event: query.event, prop: query.prop }),
      store.activeTimes(site.id, now, site.timezone),
      revenueLoad,
      eventName ? store.eventDetail(site.id, range, eventName, 10, 20, now) : null,
      details ? store.breakdown(site.id, range, details.tab.dimension, DETAILS_LIMIT, filters) : null,
      store.scrollDepth(site.id, range, CARD_LIMIT),
      // "Why did it change?" is a bonus: if it fails, the rest of the overview still shows.
      loadExplanation(store, site.id, range, previous, filters).catch((e) => {
        console.error("explanation query failed", e);
        return null;
      }),
      // The comparison is a bonus too: if it fails, the overview shows without it.
      compareMode
        ? loadComparison(store, site.id, range, panels.map((p) => p.tab.dimension), now, filters).catch((e) => {
            console.error("comparison query failed", e);
            return null;
          })
        : null,
      chartLoad,
      // New vs returning is a bonus too: if it fails, the rest of the overview still shows.
      store.returningSplit(site.id, range, filters).catch((e) => {
        console.error("returning visitors query failed", e);
        return null;
      }),
      landingLoad,
      // "Things to know" is about the whole site, so it steps aside while filtering. A bonus too.
      filters.length === 0
        ? firstEventLoad
            .then((first) => loadHighlights(store, site.id, range, previous, first ?? site.createdAt))
            .catch((e) => {
              console.error("highlights query failed", e);
              return null;
            })
        : null,
    ]);
    // Revenue is not filtered yet, so its tiles would not add up against filtered visitors: hide them while filtering.
    revenue = filters.length > 0 ? null : revenueKpis(revenueSummaries.current, revenueSummaries.previous, overview.summary.visitors, overview.previous.visitors);
    chartRevenue = revenue && chartPurchases ? toChartRevenue(overview.series.map((p) => p.t), revenue.currency, chartPurchases) : null;
  } catch (e) {
    console.error("dashboard query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load analytics data. Check the server logs.";
  }
  try {
    // Notes are a bonus: if they cannot be read (for example the migration is not applied yet), the charts still show.
    const day = (t: number) => localDayKey(new Date(t).toISOString(), site.timezone);
    notes = await getNoteStore().list(site.id, day(range.start.getTime()), day(range.end.getTime() - 1));
  } catch (e) {
    console.error("notes query failed", e);
  }
  // Owners, admins and members can add notes and save segments; viewers only read them.
  const canEdit = role !== "viewer";
  let segments: Segment[] = [];
  try {
    // Segments are a bonus too: without them (for example before the migration) the report still works.
    segments = await getSegmentStore().list(site.id);
  } catch (e) {
    console.error("segments query failed", e);
  }
  const empty = filters.length === 0 && overview && overview.summary.pageviews === 0 && overview.previous.pageviews === 0;
  // No custom events in this period: only a site that never sent one is asked to set them up.
  const eventsState =
    events?.kind === "names" && events.rows.length === 0 ? emptyReport(await readLastSeen(site.id, "custom_events"), site.timezone) : undefined;
  // A site that has never sent an event leads with the setup steps instead of a dashboard of zeros.
  // When counting began: the first visit, as the script often goes in after the site is added.
  const [installStatus, firstEvent] = await Promise.all([readInstallStatus(site.id), firstEventLoad]);
  const countingSince = firstEvent ?? site.createdAt;
  const onHold = installStatus?.state === "on_hold";
  // Only the on-hold panel shows the picker; a payment provider or crawler key can already be connected then.
  const installMarks = onHold ? await readFeatureMarks(site) : {};

  // The breakdown, events and scroll cards, with rough heights in table rows so the two columns come out even.
  const listWeight = (rows: number) => 3 + Math.max(Math.min(rows, CARD_LIMIT), 4) + (rows > CARD_LIMIT ? 1 : 0);
  const overviewCards = (): ColumnCard[] => {
    const ov = overview;
    const ev = events;
    if (!ov || !ev) return [];
    const sc = scroll && scroll.all.views > 0 ? scroll : null;
    // The setup steps read best across the full width; a short "none in this period" does not need it.
    const eventsSetupShown = ev.kind === "names" && ev.rows.length === 0 && eventsState?.kind !== "quiet";
    return [
      ...panels.map(({ panel, tab }) => {
        const rows = ov.breakdowns[tab.dimension] ?? [];
        return {
          key: panel.id,
          weight: listWeight(rows.length) + (tab.dimension === "country" && rows.length > 0 ? 7 : 0),
          node: (
            <BreakdownCard
              panel={panel}
              tab={tab}
              rows={rows}
              totalVisitors={ov.summary.visitors}
              params={query}
              basePath={basePath}
              filterable
              viewAll
              siteDomain={site.domain}
              pageReportHref={openPage}
              landingMoney={landing ?? undefined}
              previousRows={comparison?.breakdowns[tab.dimension]}
              share={<ShareCardButton {...shareBase} card={panel.id} dimension={tab.dimension} title={panel.title} />}
            />
          ),
        };
      }),
      ...(returning
        ? [
            {
              key: "returning",
              weight: 9,
              node: (
                <ReturningCard
                  split={returning}
                  mode={site.mode}
                  siteId={site.id}
                  canEdit={canEdit}
                  installHref={installPath(site.id)}
                  weeklyHref={`${basePath}/returning`}
                  filters={filters}
                  params={query}
                  basePath={basePath}
                />
              ),
            },
          ]
        : []),
      {
        key: "events",
        weight: eventsSetupShown ? 8 : listWeight(ev.rows.length),
        wide: eventsSetupShown && !sc,
        node: <EventsCard report={ev} params={query} basePath={basePath} setupPrompt={eventsSetup(site).prompt} empty={eventsState} />,
      },
      // From the optional scroll add-on: only once it sends data.
      ...(sc ? [{ key: "scroll", weight: listWeight(sc.rows.length) + 1, node: <ScrollDepthCard report={sc} siteDomain={site.domain} /> }] : []),
    ];
  };

  return (
    <>
      <PageHeader
        title="Overview"
        actions={
          <>
            <FilterBar
              filters={filters}
              basePath={basePath}
              params={query}
              suggestions={overview ? filterSuggestions(overview.breakdowns) : {}}
              segments={{ siteId: site.id, list: segments, canEdit }}
            />
            <RangeMenu range={range} basePath={basePath} params={query} />
            <CompareToggle mode={compareMode} basePath={basePath} params={query} />
            {/* A plain link: the browser downloads the ZIP the export route sends, for this range and these filters. */}
            <a href={exportHref(site.id, query)} download className="btn h-9 !px-2.5 text-muted" title="Download these reports as CSV files" aria-label="Export as CSV">
              <DownloadIcon />
            </a>
            <RefreshButton />
          </>
        }
      />

      <FilterChips filters={filters} basePath={basePath} params={query} remote={remoteIconsEnabled()} note="Custom events, scroll depth, active times and revenue are not filtered yet." />

      {onHold && (
        <section className="card mb-5 p-5 sm:p-6" aria-labelledby="finish-setup">
          <SectionTitle icon={<PulseIcon />} tone="orange" id="finish-setup">
            Finish setting up {site.domain}
          </SectionTitle>
          <p className="mt-1 text-sm text-muted">No visits yet. Your numbers show up here as soon as the first one arrives.</p>
          <InstallPanel {...installSiteProps(site, installStatus)} compact moreHref={installPath(site.id)} marks={installMarks} initialFeatures={suggestedFeatures(installMarks, site.mode === "product")} />
        </section>
      )}

      {empty && !onHold && (
        <div className="mb-5">
          <Notice title={`No visits from ${site.domain} in this period.`}>Try a longer date range.</Notice>
        </div>
      )}

      {error || !overview || !events || !activeTimes ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <div className="space-y-5">
          {highlights && !onHold && (
            <ThingsToKnow
              highlights={highlights}
              words={periodWords(range.preset)}
              comparedWith={comparedWith(previous)}
              siteId={site.id}
              params={query}
              trackingSince={countingSince}
              timeZone={clock.zone}
            />
          )}
          <OverviewChart
            series={overview.series}
            summary={overview.summary}
            previous={overview.previous}
            engagement={overview.engagement}
            previousEngagement={overview.previousEngagement}
            revenue={revenue}
            chartRevenue={chartRevenue}
            remoteIcons={remoteIconsEnabled()}
            interval={range.interval}
            siteId={site.id}
            notes={notes.map((n) => ({ id: n.id, day: n.day, text: n.text }))}
            canEditNotes={canEdit}
            today={localDayKey(new Date().toISOString(), site.timezone)}
            timeZone={site.timezone}
            axis={buckets(range, range.end).map((t) => t.toISOString())}
            inProgress={range.end.getTime() > Date.now()}
            countingSince={firstEvent ? firstEvent.toISOString() : null}
            zoneLabel={zoneSummary(site.timezone)}
            settingsHref={role === "viewer" ? undefined : `${basePath}/settings`}
            compare={comparison ? { series: comparison.series, label: rangeLabel({ ...comparison.range, preset: "custom" }) } : null}
            share={<ShareCardButton {...shareBase} card="overview" dimension={null} title="Visitors" />}
            intervals={intervalChoices(range).map((key) => ({ key, href: hrefWith(basePath, query, { interval: key === intervalsFor(range.start, range.end)[0] ? null : key }) }))}
          />
          {explanation && <ChangeInsight explanation={explanation} previous={previous} basePath={basePath} params={query} trackingSince={countingSince} clockZone={clock.zone} />}
          <CardColumns cards={overviewCards()} />
          <ActiveTimesCard data={activeTimes} />
        </div>
      )}
      {details && detailRows && overview && (
        <BreakdownDetails panel={details.panel} tab={details.tab} rows={detailRows} totalVisitors={overview.summary.visitors} params={query} basePath={basePath} siteDomain={site.domain} pageReportHref={openPage} />
      )}
      {eventName && eventDetail && (
        <EventDrawer
          name={eventName}
          detail={eventDetail}
          interval={range.interval}
          closeHref={hrefWith(basePath, query, { event_detail: null })}
          propertiesHref={hrefWith(basePath, query, { event_detail: null, event: eventName, prop: null })}
          visitorHref={(id) => hrefWith(`${basePath}/visitors/${encodeURIComponent(id)}`, { range: query.range, from: query.from, to: query.to }, { back: "overview" })}
          timeZone={site.timezone}
          clockZone={clock.zone}
          siteDomain={site.domain}
        />
      )}
    </>
  );
}
