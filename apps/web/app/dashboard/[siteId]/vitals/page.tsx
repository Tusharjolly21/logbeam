import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { SetupSteps } from "@/components/install/setup-steps";
import { dimensionMark } from "@/components/dimension-mark";
import { BoltIcon, FileIcon, GlobeIcon, MonitorIcon } from "@/components/icons";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { pageLabel } from "@/lib/journeys/page-label";
import { RatingBar, VitalsOverview } from "@/components/vitals-overview";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { dimensionLabel } from "@/lib/dashboard/labels";
import { formatCount } from "@/lib/format";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { vitalsSetup } from "@/lib/install/setup-props";
import { readLastSeen } from "@/lib/install-status";
import { emptyReport } from "@/lib/dashboard/last-seen";
import { getStatsSource } from "@/lib/stats";
import { formatVital, isVitalMetric, rate, VITAL_METRICS, VITAL_NAMES, type VitalMetric, type VitalsDimension, type VitalsRow } from "@/lib/stats/vitals";
import { loadVitalsReport, type VitalsReport } from "@/lib/vitals/report";
import { RATING } from "@/lib/vitals/style";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Web vitals · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const TABLES: { dimension: VitalsDimension; title: string; keyLabel: string; icon: ReactNode; tone: "blue" | "purple" | "teal" | "orange" }[] = [
  { dimension: "page", title: "Pages", keyLabel: "Page", icon: <FileIcon />, tone: "blue" },
  { dimension: "device", title: "Devices", keyLabel: "Device", icon: <MonitorIcon />, tone: "purple" },
  { dimension: "browser", title: "Browsers", keyLabel: "Browser", icon: <GlobeIcon />, tone: "orange" },
  { dimension: "country", title: "Countries", keyLabel: "Country", icon: <GlobeIcon />, tone: "teal" },
];

/** One metric's 75th percentile per page, device, browser or country, with the good / poor split. */
function VitalsTable({ rows, metric, dimension, keyLabel, remote }: { rows: VitalsRow[]; metric: VitalMetric; dimension: VitalsDimension; keyLabel: string; remote: boolean }) {
  if (rows.length === 0) return <EmptyState icon={<BoltIcon />} title="Nothing measured in this period" />;
  return (
    <table className="mt-3 w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted">
          <th className="pb-2 font-medium">{keyLabel}</th>
          <th className="w-16 pb-2 text-right font-medium">Loads</th>
          <th className="w-[4.75rem] pb-2 text-right font-medium" title="What 3 in 4 visits beat (75th percentile)">Typical</th>
          <th className="hidden w-24 pb-2 pl-4 font-medium sm:table-cell" title="Share of page loads rated good, needs work and poor">Good / poor</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const rating = r.p75 === null ? null : rate(metric, r.p75);
          const mark = dimension === "page" ? null : dimensionMark(dimension, r.key, { remote });
          return (
            <tr key={r.key} className="border-t border-line">
              <td className="max-w-0 py-2 pr-2">
                <span className="flex min-w-0 items-center gap-2">
                  {mark}
                  <span className="truncate" title={dimension === "page" ? r.key : undefined}>{r.key === "" ? "(unknown)" : dimension === "page" ? pageLabel(r.key) : dimensionLabel(dimension, r.key)}</span>
                </span>
              </td>
              <td className="tabular py-2 text-right text-muted">{formatCount(r.samples)}</td>
              <td className="py-2 text-right">
                {rating && <span className={`tabular inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${RATING[rating].text}`} style={{ background: `color-mix(in srgb, currentColor 12%, transparent)` }}>{formatVital(metric, r.p75)}</span>}
              </td>
              <td className="hidden py-2 pl-4 sm:table-cell">
                <RatingBar score={r} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Web vitals: how fast the site feels to real visitors, from the optional vitals add-on. Five tiles
 * (`?metric=` picks the one charted and broken down), the trend, and the slowest places.
 */
export default async function VitalsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const range = resolveRange(query, new Date(), site.timezone);
  const basePath = `/dashboard/${site.id}/vitals`;
  const metric: VitalMetric = isVitalMetric(query.metric) ? query.metric : "lcp";
  const remote = remoteIconsEnabled();

  let report: VitalsReport | null = null;
  let error: string | null = null;
  try {
    report = await loadVitalsReport(getStatsSource(), site.id, range, metric);
  } catch (e) {
    console.error("vitals query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load web vitals. Check the server logs.";
  }
  const hrefFor = Object.fromEntries(VITAL_METRICS.map((m) => [m, hrefWith(basePath, query, { metric: m === "lcp" ? null : m })])) as Record<VitalMetric, string>;
  const vitals = vitalsSetup(site);
  // Nothing measured in this period: only a site whose add-on never sent anything is asked to set it up.
  const empty = report?.pageLoads === 0 ? emptyReport(await readLastSeen(site.id, "vitals"), site.timezone) : null;

  return (
    <>
      <PageHeader title="Web vitals" actions={<RangeMenu range={range} basePath={basePath} params={query} />}>
        How fast and steady your pages feel to real visitors, scored with Google&apos;s thresholds. Green is good.
      </PageHeader>
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : empty?.kind === "quiet" ? (
        <Card title="Web vitals" icon={<BoltIcon />} tone="orange">
          <EmptyState icon={<BoltIcon />} title="No page loads measured in this period">
            The vitals add-on last measured a page load on {empty.lastDay}. Try a longer date range.
          </EmptyState>
        </Card>
      ) : empty ? (
        <Card title="Web vitals" icon={<BoltIcon />} tone="orange">
          <SetupSteps
            icon={<BoltIcon />}
            title={empty.neverSeen ? "No web vitals yet" : "No web vitals in this period"}
            prompt={vitals.prompt}
            moreHref={vitals.everythingHref}
            promptHint="It adds one small script next to LogBeam's. Under 1 KB, never counted toward your plan."
            byHand={<CodeBlock label="Next to your LogBeam script tag" text={vitals.tag} />}
          >
            See how fast your pages load and respond for real visitors, page by page.
          </SetupSteps>
        </Card>
      ) : (
        <div className="space-y-5">
          <VitalsOverview summary={report.summary} metric={metric} series={report.series} hrefFor={hrefFor} interval={range.interval} timeZone={site.timezone} />
          <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            {TABLES.map((t) => (
              <Card key={t.dimension} title={t.title} icon={t.icon} tone={t.tone} hint={`${VITAL_NAMES[metric].plain} that 3 in 4 visits beat, most visited first.`}>
                <VitalsTable rows={report.breakdowns[t.dimension]} metric={metric} dimension={t.dimension} keyLabel={t.keyLabel} remote={remote} />
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted">
            Measured on {formatCount(report.pageLoads)} page loads by the vitals add-on. A score is the value three quarters of page loads beat, rated with Google&apos;s thresholds.
          </p>
        </div>
      )}
    </>
  );
}
