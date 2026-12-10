import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { Card, ErrorPanel } from "@/components/card";
import { FlagIcon, GlobeIcon, MonitorIcon, PhoneIcon, SearchIcon, TabletIcon, FileIcon } from "@/components/icons";
import { RangeMenu } from "@/components/range-menu";
import { AiAnswersCard } from "@/components/search-console/ai-answers-card";
import { ConnectPanel } from "@/components/search-console/connect-panel";
import { SearchChart } from "@/components/search-console/search-chart";
import { displayRows } from "@/components/search-console/rows";
import { SearchTable } from "@/components/search-console/search-table";
import { PageHeader } from "@/components/shell/page-header";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { firstValues } from "@/lib/dashboard/href";
import { previousRange, resolveRange } from "@/lib/range";
import { loadSearchReport } from "@/lib/search-console/load";
import { propertyLabel } from "@/lib/search-console/properties";
import { searchSourceFor } from "@/lib/search-console/read";
import type { SearchReport } from "@/lib/search-console/report";
import { GoogleApiError } from "@/lib/search-console/types";
import { dayLabel, pagePath } from "@/lib/search-console/view";
import { getSiteForPage } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const metadata = { title: "Google search · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const DEVICE_ICONS: Record<string, React.ReactNode> = {
  Desktop: <MonitorIcon width={14} height={14} />,
  Mobile: <PhoneIcon width={14} height={14} />,
  Tablet: <TabletIcon width={14} height={14} />,
};

/**
 * Google search: the site's Google Search Console numbers, read live from Google for the chosen period. Searches,
 * pages, countries and devices, and Google's AI answers (AI Overviews and AI Mode) side by side with the rest.
 */
export default async function SearchPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const now = new Date();
  const range = resolveRange(query, now, site.timezone);
  const basePath = `/dashboard/${site.id}`;
  const settingsHref = `${basePath}/settings/search-console`;
  const connectHref = `/api/sites/${site.id}/search-console/connect`;
  const canEdit = role !== "viewer";

  let source = await searchSourceFor(site.id);
  let report: SearchReport | null = null;
  let error: string | null = null;
  if (source.kind === "ready") {
    try {
      report = await loadSearchReport(source.source, range, previousRange(range, now), (e) => console.error("Search Console AI query failed", e instanceof Error ? e.message : e));
    } catch (e) {
      console.error("Search Console query failed", e instanceof Error ? e.message : e);
      if (e instanceof GoogleApiError && e.kind === "revoked") source = await searchSourceFor(site.id);
      else error = e instanceof GoogleApiError ? `Google did not answer: ${e.message}` : "Could not read Search Console. Try again in a minute.";
    }
  }
  const property = source.kind === "ready" ? propertyLabel(source.property) : null;
  const siteUrl = (path: string) => `https://${site.domain}${path.startsWith("/") ? path : `/${path}`}`;

  return (
    <>
      <PageHeader title="Google search" actions={<RangeMenu range={range} basePath={`${basePath}/search`} params={query} />}>
        How people find {site.domain} on Google: the searches that show it, and Google&apos;s AI answers.
      </PageHeader>
      {source.kind !== "ready" ? (
        <ConnectPanel state={source} domain={site.domain} settingsHref={settingsHref} connectHref={connectHref} canEdit={canEdit} />
      ) : error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <div className="space-y-5">
          <SearchChart report={report} />
          <p className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <BrandMark id="google" size={12} />
              {source.demo ? "Sample Search Console numbers" : "Live from Google Search Console"}
              {property && (
                <>
                  {" · "}
                  {source.demo ? (
                    property.name
                  ) : (
                    <Link href={settingsHref} className="text-ink underline-offset-2 hover:underline">
                      {property.name}
                    </Link>
                  )}
                </>
              )}
            </span>
            <span>Days follow Google&apos;s clock (Pacific Time).</span>
            {report.incompleteFrom && <span>Numbers from {dayLabel(report.incompleteFrom)} on are still coming in.</span>}
          </p>

          {report.ai && <AiAnswersCard report={report} siteUrl={siteUrl} />}

          <Card title="Searches" icon={<SearchIcon />} hint="What people typed on Google when your site showed up. Google leaves out rare searches to protect privacy.">
            <SearchTable
              rows={displayRows(report.all.queries)}
              keyLabel="Search"
              keyIcon={<SearchIcon />}
              first={12}
              empty={{ title: "No searches in this period", text: "Google did not show your site for any search it reports. Try a longer date range." }}
            />
          </Card>

          <Card title="Pages" icon={<FileIcon />} hint="Your pages as Google showed them.">
            <SearchTable
              rows={displayRows(report.all.pages, { label: pagePath, open: (k) => (k.startsWith("http") ? k : siteUrl(k)) })}
              keyLabel="Page"
              keyIcon={<FileIcon />}
              empty={{ title: "No pages in this period", text: "Google did not show any of your pages. Try a longer date range." }}
            />
          </Card>

          <div className="grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <Card title="Countries" icon={<GlobeIcon />} hint="Where the people searching were.">
              <SearchTable
                rows={displayRows(report.all.countries, {
                  label: (k) => (/^[A-Z]{2}$/.test(k) ? countryName(k) : "Unknown"),
                  mark: (k) => (
                    <span className="w-4 shrink-0 text-center" aria-hidden>
                      {countryFlag(k) || <GlobeIcon width={13} height={13} />}
                    </span>
                  ),
                })}
                keyLabel="Country"
                keyIcon={<FlagIcon />}
                compact
                first={8}
                empty={{ title: "No countries in this period", text: "Try a longer date range." }}
              />
            </Card>
            <Card title="Devices" icon={<MonitorIcon />}>
              <SearchTable
                rows={displayRows(report.all.devices, { mark: (k) => <span className="shrink-0 text-muted">{DEVICE_ICONS[k] ?? <MonitorIcon width={14} height={14} />}</span> })}
                keyLabel="Device"
                keyIcon={<MonitorIcon />}
                compact
                empty={{ title: "No devices in this period", text: "Try a longer date range." }}
              />
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
