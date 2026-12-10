import Link from "next/link";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { CalendarIcon, NewPersonIcon, ReturnIcon } from "@/components/icons";
import { Kpi, KpiStrip } from "@/components/kpi";
import { RememberVisitors } from "@/components/returning/remember-visitors";
import { RetentionGrid } from "@/components/returning/retention-grid";
import { Segmented } from "@/components/segmented";
import { PageHeader } from "@/components/shell/page-header";
import { ShareCardButton } from "@/components/share/share-card-button";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { parseRetentionWeeks, RETENTION_WEEK_CHOICES, retentionView, type RetentionView } from "@/lib/dashboard/retention";
import { formatCount, formatRate } from "@/lib/format";
import { installPath } from "@/lib/install/paths";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Returning visitors · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * Do people come back? One row per week of new visitors, with the share that came back in each week after. Only
 * visitors the browser remembers (Product mode) count, so a Private mode site is told why it sees nothing and can
 * turn remembering on from here.
 */
export default async function ReturningPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const weeks = parseRetentionWeeks(query.weeks);
  const basePath = `/dashboard/${site.id}/returning`;

  let view: RetentionView | null = null;
  let error: string | null = null;
  try {
    view = retentionView(await getStatsSource().weeklyRetention(site.id, weeks, new Date(), site.timezone));
  } catch (e) {
    console.error("retention query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load returning visitors. Check the server logs.";
  }

  const picker = (
    <Segmented
      label="Weeks shown"
      value={String(weeks)}
      items={[...RETENTION_WEEK_CHOICES].sort((a, b) => a - b).map((w) => ({ key: String(w), label: `${w} weeks`, href: hrefWith(basePath, query, { weeks: w === RETENTION_WEEK_CHOICES[0] ? null : String(w) }) }))}
    />
  );

  return (
    <>
      <PageHeader
        title="Returning visitors"
        actions={
          <>
            {view && view.newVisitors > 0 && (
              <ShareCardButton variant="button" siteId={site.id} domain={site.domain} card="returning" subject={String(weeks)} dimension={null} title="Returning visitors" rangeLabel={`Last ${weeks} weeks`} range={{}} />
            )}
            {picker}
          </>
        }
      >
        Of the people who found your site each week, how many came back in the weeks after. Weeks start on Monday, in {site.timezone}.
      </PageHeader>
      {error || !view ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : view.newVisitors === 0 ? (
        <Card title="Week by week" icon={<ReturnIcon />}>
          {site.mode !== "product" ? (
            <EmptyState icon={<ReturnIcon />} title="Can’t tell who came back yet" action={<RememberVisitors siteId={site.id} canEdit={role !== "viewer"} installHref={installPath(site.id)} />}>
              This site is in Private mode, which gives each visitor a new id every day, so someone who comes back looks new. Turn on remembering to keep an anonymous id in each visitor’s browser.
            </EmptyState>
          ) : (
            <EmptyState
              icon={<ReturnIcon />}
              title="Waiting for remembered visitors"
              action={
                <Link href={installPath(site.id)} className="btn btn-sm">
                  Check the tag
                </Link>
              }
            >
              Remembering is on, but no visitor with a remembered id arrived in the last {weeks} weeks. Your tag needs <code className="text-ink">data-mode=&quot;product&quot;</code>.
            </EmptyState>
          )}
        </Card>
      ) : (
        <div className="space-y-5">
          <KpiStrip columns={3} standalone stack>
            <Kpi label={`New visitors, last ${weeks} weeks`} icon={<NewPersonIcon />} value={formatCount(view.newVisitors)} change={null} hint="People whose first visit ever was in these weeks" />
            <Kpi label="Came back the next week" icon={<ReturnIcon />} value={formatRate(view.week1)} change={null} hint="Average over the weeks that have finished, weighted by how many new visitors each had" />
            <Kpi label="Still coming 4 weeks later" icon={<CalendarIcon />} value={formatRate(view.week4)} change={null} hint="Average over the weeks that have finished, weighted by how many new visitors each had" />
          </KpiStrip>
          <Card
            title="Week by week"
            icon={<ReturnIcon />}
            hint="Each row is the people who first came that week. Move right to see how many came back 1, 2, 3… weeks later. The dashed cell is this week, still running."
          >
            <div className="mt-4">
              <RetentionGrid view={view} />
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
