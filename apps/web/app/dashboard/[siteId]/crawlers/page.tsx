import Link from "next/link";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { CrawlerChart } from "@/components/crawler-chart";
import { CrawlerTable } from "@/components/crawler-table";
import { BotIcon, FileIcon, LayersIcon, PulseIcon, SparkleIcon } from "@/components/icons";
import { Kpi } from "@/components/kpi";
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

export const dynamic = "force-dynamic";
export const metadata = { title: "AI crawlers · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function CrawlersPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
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
  const shown = filter.purpose ? [filter.purpose] : PURPOSES;

  return (
    <>
      <PageHeader title="AI crawlers" actions={<RangeMenu range={range} basePath={here} params={{ ...query, limit: undefined }} />} />
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : nothingYet ? (
        <div className="card">
          <EmptyState
            icon={<SparkleIcon />}
            title="No AI crawler visits yet"
            action={
              <Link href={`${basePath}/settings/crawlers`} className="btn btn-primary btn-sm">
                Set up crawler tracking
              </Link>
            }
          >
            AI crawlers such as GPTBot and ClaudeBot do not run JavaScript, so the tracking script never sees them. Send the requests your server handles to LogBeam with a crawler key, and this page shows which AI companies read your site, which pages and why.
          </EmptyState>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 [&>*]:min-w-0 sm:grid-cols-3">
            <Kpi
              label="Requests"
              icon={<PulseIcon />}
              hint="Requests from known AI crawlers. A retried report is counted once."
              value={formatCount(report.requests)}
              change={report.previousRequests > 0 ? percentChange(report.requests, report.previousRequests) : null}
            />
            <Kpi label="Pages crawled" icon={<FileIcon />} hint="Different pages (host and path) that a crawler asked for." value={formatCount(report.pages)} change={null} />
            <Kpi label="AI providers" icon={<LayersIcon />} hint="Different companies whose crawlers came by." value={formatCount(report.providers)} change={null} />
          </div>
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
            <CrawlerTable rows={report.rows.slice(0, limit)} siteDomain={site.domain} timeZone={site.timezone} />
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
