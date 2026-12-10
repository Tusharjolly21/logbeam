import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { BarList } from "@/components/bar-list";
import { Card, ErrorPanel } from "@/components/card";
import { dimensionMark } from "@/components/dimension-mark";
import { ArrowLeftIcon, ArrowRightIcon, BagIcon, FilterIcon, GlobeIcon, LinkIcon, MonitorIcon } from "@/components/icons";
import { PageOpenLink } from "@/components/page-open-link";
import { FlowList } from "@/components/pages/flow-list";
import { PageOutcomes } from "@/components/pages/page-outcomes";
import { PageOverview, type PageFigures } from "@/components/pages/page-overview";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { backTarget } from "@/lib/dashboard/back";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { dimensionLabel } from "@/lib/dashboard/labels";
import { pageUrl } from "@/lib/dashboard/page-url";
import { formatCount, percentChange } from "@/lib/format";
import { getGoalStore } from "@/lib/goals";
import type { Goal } from "@/lib/goals/types";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { pageLabel } from "@/lib/journeys/page-label";
import { pageReportHref, parsePagePath, PATH_PARAM } from "@/lib/pages/href";
import { loadPageReport, parseSourceView, shareChange, shareOf, SOURCE_VIEW_PARAM, type PageReport } from "@/lib/pages/report";
import { resolveRange } from "@/lib/range";
import { readRevenueEmptyState } from "@/lib/revenue/read-readiness";
import type { RevenueEmptyState } from "@/lib/revenue/readiness";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import { filterPatch } from "@/lib/stats/filters";
import { averageDepth } from "@/lib/stats/scroll";
import type { Row } from "@/lib/stats/types";
import { zoneSummary } from "@/lib/timezone-names";

export const dynamic = "force-dynamic";
export const metadata = { title: "Page · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const bars = (rows: readonly Row[]) => rows.map((r) => ({ key: r.key, visitors: r.visitors, count: r.pageviews }));

function figures(r: PageReport): PageFigures {
  const landed = shareOf(r.flow.entries, r.flow.total);
  const left = shareOf(r.flow.exits, r.flow.total);
  const seconds = r.flow.timeOnPage.medianSeconds;
  const before = r.previousFlow.timeOnPage.medianSeconds;
  return {
    visitors: r.summary.visitors,
    pageviews: r.summary.pageviews,
    change: { visitors: percentChange(r.summary.visitors, r.previous.visitors), pageviews: percentChange(r.summary.pageviews, r.previous.pageviews) },
    timeOnPage: { seconds, change: seconds === null || before === null ? null : percentChange(seconds, before) },
    landed: { value: landed, change: shareChange(landed, shareOf(r.previousFlow.entries, r.previousFlow.total)) },
    left: { value: left, change: shareChange(left, shareOf(r.previousFlow.exits, r.previousFlow.total)) },
    scrolled: r.scroll ? averageDepth(r.scroll) : null,
  };
}

/**
 * One page's own report (`?path=/pricing`): its visitors and views over time, how long people stay, where they
 * came from (the page before, and the source of the visit) and went next, and what they did afterwards (goals,
 * purchases). Reached by clicking a page in the overview's Pages card, its View all list, or Journeys; every page
 * listed here opens its own report in turn.
 */
export default async function PageReportPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const path = parsePagePath(query);
  if (!path) notFound();
  const range = resolveRange(query, new Date(), site.timezone);
  const basePath = `/dashboard/${site.id}/pages`;
  const sourceView = parseSourceView(query[SOURCE_VIEW_PARAM]);
  const back = backTarget(site.id, query, "overview");
  const keep = { range: query.range, from: query.from, to: query.to };
  const remote = remoteIconsEnabled();
  const name = pageLabel(path);
  // Pages listed here open their own report, and come back to wherever this one was opened from.
  const reportHref = (p: string) => hrefWith(basePath, query, { [PATH_PARAM]: p, [SOURCE_VIEW_PARAM]: null });

  let report: PageReport | null = null;
  let goals: Goal[] = [];
  let revenueEmpty: RevenueEmptyState | null = null;
  let error: string | null = null;
  try {
    // Goals are a bonus: without them (for example before the migration) the rest of the report still works.
    goals = await getGoalStore()
      .list(site.id)
      .catch((e) => {
        console.error("goals query failed", e);
        return [];
      });
    report = await loadPageReport(getStatsSource(), site.id, range, path, { goals, sourceView });
    if (!report.purchases) revenueEmpty = await readRevenueEmptyState(site.id).catch(() => null);
  } catch (e) {
    console.error("page report query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load this page's report. Check the server logs.";
  }
  const live = pageUrl(site.domain, path);

  return (
    <>
      <BackLink href={back.href} className="mb-3">
        {back.label}
      </BackLink>
      <PageHeader
        title={name}
        actions={
          <>
            <Link
              href={hrefWith(`/dashboard/${site.id}`, keep, filterPatch({ dimension: "page", value: path }))}
              className="btn h-9 gap-2 !px-3 [&>svg]:size-[15px] [&>svg]:text-muted"
              title="Show the whole overview for visits that viewed this page"
            >
              <FilterIcon />
              Filter overview
            </Link>
            <RangeMenu range={range} basePath={basePath} params={query} />
          </>
        }
      >
        <span className="group inline-flex min-w-0 items-center gap-1.5">
          <code className="truncate font-mono text-[0.8125rem] text-ink">
            {site.domain}
            {path}
          </code>
          <PageOpenLink url={live} label={name} className="opacity-100" />
        </span>
      </PageHeader>
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <div className="space-y-5">
          <PageOverview series={report.series} figures={figures(report)} interval={range.interval} timeZone={site.timezone} zoneLabel={zoneSummary(site.timezone)} />
          <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <Card title="Came from" icon={<ArrowLeftIcon />} hint="The page people were on just before this one. A reload counts once.">
              <FlowList side="previous" rows={report.flow.previous} total={report.flow.total} reportHref={reportHref} siteDomain={site.domain} />
            </Card>
            <Card title="Went next" icon={<ArrowRightIcon />} hint="The page people opened right after this one, or whether they left the site.">
              <FlowList side="next" rows={report.flow.next} total={report.flow.total} reportHref={reportHref} siteDomain={site.domain} />
            </Card>
            <Card
              title="How they found the site"
              icon={<LinkIcon />}
              hint="Visits that viewed this page, under where the visit started: the site or link people came from."
              tabs={[
                { label: "Sources", href: hrefWith(basePath, query, { [SOURCE_VIEW_PARAM]: null }), active: sourceView === "source" },
                { label: "Channels", href: hrefWith(basePath, query, { [SOURCE_VIEW_PARAM]: "channel" }), active: sourceView === "channel" },
              ]}
            >
              <BarList
                rows={bars(report.sources)}
                keyLabel={sourceView === "source" ? "Source" : "Channel"}
                emptyLabel="Direct / none"
                label={(k) => dimensionLabel(sourceView, k)}
                mark={(k) => dimensionMark(sourceView, k, { remote })}
                shareOf={report.summary.visitors}
              />
            </Card>
            <Card title="After viewing it" icon={<BagIcon />} hint="What people went on to do: goals reached later in the same visit, and purchases by people who had seen this page.">
              <PageOutcomes
                report={report}
                visits={report.summary.visitors}
                revenueEmpty={revenueEmpty}
                siteGoals={goals.length}
                goalHref={(id) => hrefWith(`/dashboard/${site.id}/goals/${id}`, keep, {})}
                goalsHref={`/dashboard/${site.id}/goals`}
                revenueHref={`/dashboard/${site.id}/settings/revenue`}
              />
            </Card>
            <Card title="Countries" icon={<GlobeIcon />} hint="Views of this page by the visitor's country.">
              <BarList rows={bars(report.countries)} keyLabel="Country" emptyLabel="(unknown)" label={(k) => dimensionLabel("country", k)} mark={(k) => dimensionMark("country", k, { remote })} />
            </Card>
            <Card title="Devices" icon={<MonitorIcon />} hint="Views of this page by the visitor's device.">
              <BarList rows={bars(report.devices)} keyLabel="Device" emptyLabel="(unknown)" label={(k) => dimensionLabel("device", k)} mark={(k) => dimensionMark("device", k, { remote })} />
            </Card>
          </div>
          <p className="text-xs text-muted">
            {formatCount(report.summary.visitors)} visitors viewed {name} {formatCount(report.summary.pageviews)} times in this period. Shares on this page are out of the{" "}
            {formatCount(report.flow.total)} times it was opened during a visit (a reload counts once).
          </p>
        </div>
      )}
    </>
  );
}
