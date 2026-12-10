import Link from "next/link";
import { ActiveFilters } from "@/components/active-filters";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { CrawlerChart } from "@/components/crawler-chart";
import { CrawlerTable } from "@/components/crawler-table";
import { BotIcon, FileIcon, LayersIcon, PulseIcon, SparkleIcon } from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { ParamPicker } from "@/components/param-picker";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { Segmented } from "@/components/segmented";
import { getCrawlerStats, isPurpose, PURPOSE_LABELS, PURPOSES, ROW_LIMIT, type CrawlerFilter, type CrawlerReport } from "@/lib/crawlers";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { PAGE_SIZE, parseLimit } from "@/lib/dashboard/limit";
import { formatCount, percentChange } from "@/lib/format";
import { previousRange, resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { SetupSteps } from "@/components/install/setup-steps";
import { crawlersSetup } from "@/lib/install/setup-props";
import { readCrawlerSetup } from "@/lib/crawlers/setup";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI crawlers · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function CrawlersPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const crawlers = crawlersSetup(site);
  const query = firstValues(await searchParams);
  const now = new Date();
  const range = resolveRange(query, now, site.timezone);
  const filter: CrawlerFilter = {
    purpose: isPurpose(query.purpose) ? query.purpose : undefined,
    provider: query.provider ? query.provider.slice(0, 64) : undefined,
  };
  const limit = Math.min(parseLimit(query.limit), ROW_LIMIT);
  const basePath = `/dashboard/${site.id}`;
  const here = `${basePath}/crawlers`;

  let report: CrawlerReport | null = null;
  let error: string | null = null;
  try {
    report = await getCrawlerStats().report(site.id, range, previousRange(range, now), filter, now);
  } catch (e) {
    console.error("crawler query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load AI crawlers. Check the server logs.";
  }
  const filtered = filter.purpose !== undefined || filter.provider !== undefined;
  const nothingYet = report !== null && !filtered && report.requests === 0 && report.previousRequests === 0;
  // Nothing in either period: only a site with no crawler key and no report ever gets the setup steps.
  const setup = nothingYet ? await readCrawlerSetup(site) : null;
  const shown = filter.purpose ? [filter.purpose] : PURPOSES;

  return (
    <>
      <PageHeader title="AI crawlers" actions={<RangeMenu range={range} basePath={here} params={{ ...query, limit: undefined }} />}>
        Which AI companies&apos; bots read your pages, how often and why.
      </PageHeader>
      <ActiveFilters
        items={[
          ...(filter.purpose
            ? [{ key: "purpose", name: "Purpose", value: PURPOSE_LABELS[filter.purpose], removeHref: hrefWith(here, query, { purpose: null, limit: null }), removeLabel: `Remove filter: Purpose is ${PURPOSE_LABELS[filter.purpose]}` }]
            : []),
          ...(filter.provider
            ? [{ key: "provider", name: "Provider", value: filter.provider, removeHref: hrefWith(here, query, { provider: null, limit: null }), removeLabel: `Remove filter: Provider is ${filter.provider}` }]
            : []),
        ]}
        clearHref={hrefWith(here, query, { purpose: null, provider: null, limit: null })}
        clearLabel={filter.purpose && filter.provider ? "Clear all" : "Clear filter"}
      />
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : setup?.kind === "receiving" ? (
        <div className="card">
          <EmptyState icon={<BotIcon />} title="No AI crawler visits in this period">
            Your server last reported one on {setup.lastDay}. Try a longer date range.
          </EmptyState>
        </div>
      ) : setup?.kind === "waiting" ? (
        <div className="card">
          <EmptyState
            icon={<BotIcon />}
            title="Waiting for your server's first report"
            action={
              <Link href={crawlers.settingsPath ?? ""} className="btn btn-sm">
                Open crawler settings
              </Link>
            }
          >
            The crawler key was made on {setup.keyDay}, and no AI crawler request has been reported with it yet. They show up here as soon as your server sends one.
          </EmptyState>
        </div>
      ) : setup ? (
        <div className="card">
          <SetupSteps
            icon={<SparkleIcon />}
            title="No AI crawler visits yet"
            prompt={crawlers.prompt}
            moreHref={crawlers.everythingHref}
            promptHint="AI crawlers skip the tracking script, so it reports them from your server, in the background."
            finish={{ title: "Create a crawler key", hint: "Your server sends it with each report.", href: crawlers.settingsPath ?? "", label: "Open settings" }}
          >
            See which AI companies, like OpenAI and Anthropic, read your site and which pages they read.
          </SetupSteps>
        </div>
      ) : (
        <div className="space-y-5">
          <KpiStrip standalone stack columns={3}>
            <Kpi
              label="Requests"
              icon={<PulseIcon />}
              hint="Requests from known AI crawlers. A retried report is counted once."
              value={formatCount(report.requests)}
              change={report.previousRequests > 0 ? percentChange(report.requests, report.previousRequests) : null}
            />
            <Kpi label="Pages crawled" icon={<FileIcon />} hint="Different pages (host and path) that a crawler asked for." value={formatCount(report.pages)} change={null} />
            <Kpi label="AI providers" icon={<LayersIcon />} hint="Different companies whose crawlers came by." value={formatCount(report.providers)} change={null} />
          </KpiStrip>
          <Card title="Crawler activity" icon={<BotIcon />} tone="orange">
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <Segmented
                label="Purpose"
                items={[
                  { key: "all", label: "All", href: hrefWith(here, query, { purpose: null, limit: null }) },
                  ...PURPOSES.map((p) => ({ key: p, label: PURPOSE_LABELS[p], href: hrefWith(here, query, { purpose: p, limit: null }) })),
                ]}
                value={filter.purpose ?? "all"}
              />
              <ParamPicker
                action={here}
                param="provider"
                label="Provider"
                allLabel="All providers"
                options={withSelected(report.providerNames, filter.provider).map((p) => ({ value: p, label: p }))}
                value={filter.provider ?? ""}
                keep={{ ...query, limit: undefined }}
              />
            </div>
            <div className="mt-4">
              <CrawlerChart series={report.series} interval={range.interval} purposes={shown} timeZone={site.timezone} />
            </div>
          </Card>
          <Card
            title="Requested pages"
            hint={`Busiest first. ${report.rows.length >= ROW_LIMIT ? `Showing the top ${ROW_LIMIT}. ` : ""}AI fetches are live lookups for a user's question; training and indexing crawls feed models and search.`}
          >
            <CrawlerTable rows={report.rows.slice(0, limit)} siteDomain={site.domain} timeZone={clock.zone} />
            {report.rows.length > limit && (
              <div className="mt-4 text-center">
                <Link href={hrefWith(here, query, { limit: String(limit + PAGE_SIZE) })} scroll={false} className="btn btn-sm">
                  Show more pages
                </Link>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

/** Keep the chosen provider in the list even when it has nothing in this range, so the picker still shows it. */
function withSelected(names: string[], selected: string | undefined): string[] {
  return selected && !names.includes(selected) ? [...names, selected] : names;
}
