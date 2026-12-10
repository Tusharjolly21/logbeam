import Link from "next/link";
import { zoneSummary } from "@/lib/timezone-names";
import { BackLink } from "@/components/back-link";
import { notFound } from "next/navigation";
import { BarList } from "@/components/bar-list";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { dimensionMark } from "@/components/dimension-mark";
import { GoalOverview } from "@/components/goal-overview";
import { BoltIcon, CheckIcon, FileIcon, GlobeIcon, LinkIcon, MonitorIcon, PeopleIcon, TagIcon, TargetIcon } from "@/components/icons";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { dimensionLabel } from "@/lib/dashboard/labels";
import { formatCount } from "@/lib/format";
import { getGoalStore } from "@/lib/goals";
import { loadGoalPage, type GoalDetailRow, type GoalPageReport } from "@/lib/goals/detail";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import type { EventRow } from "@/lib/stats/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Goal · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const bars = (rows: readonly EventRow[]) => rows.map((r) => ({ key: r.key, visitors: r.visitors, count: r.events }));
const rated = (rows: readonly GoalDetailRow[]) => rows.map((r) => ({ key: r.key, visitors: r.visitors, count: r.events, rate: r.rate }));

/**
 * One goal over a period: converting visitors, conversions and rate against the previous period, the
 * trend, and where conversions happened and came from, each source, country and device with its own
 * conversion rate. Event goals also break conversions down by an event property (`?prop=`).
 */
export default async function GoalPage({ params, searchParams }: { params: Promise<{ siteId: string; goalId: string }>; searchParams: Search }) {
  const { siteId, goalId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const goal = (await getGoalStore().list(site.id)).find((g) => g.id === goalId);
  if (!goal) notFound();
  const range = resolveRange(query, new Date(), site.timezone);
  const basePath = `/dashboard/${site.id}/goals/${goal.id}`;
  const keep = { range: query.range, from: query.from, to: query.to };
  const remote = remoteIconsEnabled();

  let report: GoalPageReport | null = null;
  let error: string | null = null;
  try {
    report = await loadGoalPage(getStatsSource(), goal, site.id, range, { property: query.prop });
  } catch (e) {
    console.error("goal query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load this goal. Check the server logs.";
  }

  return (
    <>
      <BackLink href={hrefWith(`/dashboard/${site.id}/goals`, keep, {})} className="mb-3">
        All goals
      </BackLink>
      <PageHeader
        title={goal.name}
        actions={
          <>
            <Link href={hrefWith(`/dashboard/${site.id}/visitors`, keep, { goal: goal.id })} className="btn h-9 gap-2 !px-3 [&>svg]:size-[15px] [&>svg]:text-muted">
              <PeopleIcon />
              Who completed it
            </Link>
            <RangeMenu range={range} basePath={basePath} params={query} />
          </>
        }
      >
        <span className="inline-flex items-center gap-1.5 [&>svg]:size-[14px]">
          {goal.kind === "page" ? <FileIcon /> : <BoltIcon />}
          {goal.kind === "page" ? "Visits page" : "Sends event"} <code className="font-mono text-[0.8125rem] text-ink">{goal.match}</code>
        </span>
      </PageHeader>
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <div className="space-y-5">
          <GoalOverview
            series={report.series}
            visitors={report.visitors}
            conversions={report.conversions}
            totalVisitors={report.totalVisitors}
            rate={report.rate}
            change={report.change}
            interval={range.interval}
            timeZone={site.timezone}
            zoneLabel={zoneSummary(site.timezone)}
          />
          <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <Card title="Sources" icon={<LinkIcon />} hint="Visits that completed the goal, under the source of their first page view. Rate is out of all visits from that source.">
              <BarList rows={rated(report.sources)} keyLabel="Source" emptyLabel="Direct / none" countLabel="Done" rateLabel="Rate" mark={(k) => dimensionMark("source", k, { remote })} />
            </Card>
            <Card title={goal.kind === "page" ? "Matching pages" : "Sent from"} icon={<FileIcon />} hint={goal.kind === "page" ? "The pages that matched the goal's pattern." : "The pages the event was sent from."}>
              <BarList rows={bars(report.pages)} keyLabel="Page" emptyLabel="(unknown)" countLabel="Done" />
            </Card>
            <Card title="Countries" icon={<GlobeIcon />} hint="Rate is out of all visitors from that country.">
              <BarList rows={rated(report.countries)} keyLabel="Country" emptyLabel="(unknown)" countLabel="Done" rateLabel="Rate" label={(k) => dimensionLabel("country", k)} mark={(k) => dimensionMark("country", k, { remote })} />
            </Card>
            <Card title="Devices" icon={<MonitorIcon />} hint="Rate is out of all visitors on that device.">
              <BarList rows={rated(report.devices)} keyLabel="Device" emptyLabel="(unknown)" countLabel="Done" rateLabel="Rate" label={(k) => dimensionLabel("device", k)} mark={(k) => dimensionMark("device", k, { remote })} />
            </Card>
          </div>
          {report.properties && (
            <Card
              title="Properties"
              icon={<TagIcon />}
             
              hint={`Completions by the value of one property sent with ${goal.match}.`}
              tabs={report.properties.keys.map((k) => ({ label: k, href: hrefWith(basePath, query, { prop: k }), active: k === report.properties!.selected }))}
            >
              {report.properties.keys.length === 0 ? (
                <EmptyState icon={<TagIcon />} title="No properties in this period">
                  Send properties with the event, like <code className="font-mono">track(&quot;{goal.match}&quot;, {"{ plan: \"pro\" }"})</code>, to break completions down by them.
                </EmptyState>
              ) : (
                <>
                  {report.properties.keys.length === 1 && (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted [&>svg]:size-[13px]">
                      <CheckIcon />
                      {report.properties.selected}
                    </p>
                  )}
                  <BarList rows={bars(report.properties.rows)} keyLabel="Value" emptyLabel="(not set)" countLabel="Done" />
                </>
              )}
            </Card>
          )}
          <p className="text-xs text-muted">
            <TargetIcon width={12} height={12} className="mr-1 inline align-[-1px]" />
            {formatCount(report.visitors)} of {formatCount(report.totalVisitors)} visitors completed this goal in this period. Completions count every matching {goal.kind === "page" ? "page view" : "event"}.
          </p>
        </div>
      )}
    </>
  );
}
