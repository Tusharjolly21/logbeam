import { Card, ErrorPanel } from "@/components/card";
import { GoalsEmpty } from "@/components/goals-empty";
import { readLastSeen } from "@/lib/install-status";
import { GoalForm } from "@/components/goal-form";
import { PlusIcon, TargetIcon } from "@/components/icons";
import { eventsSetup } from "@/lib/install/setup-props";
import { GoalsTable } from "@/components/goals-table";
import { RangeMenu } from "@/components/range-menu";
import { ShareCardButton } from "@/components/share/share-card-button";
import { PageHeader } from "@/components/shell/page-header";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatCount } from "@/lib/format";
import { getGoalStore } from "@/lib/goals";
import { loadGoalsReport, type GoalsReport } from "@/lib/goals/report";
import { resolveRange } from "@/lib/range";
import { rangeLabel } from "@/lib/range-label";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Goals · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function GoalsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  // Viewers, and everyone on the public demo, read goals but cannot add or delete them.
  const canEdit = role !== "viewer";
  const query = firstValues(await searchParams);
  const range = resolveRange(query, new Date(), site.timezone);
  const basePath = `/dashboard/${site.id}/goals`;

  let report: GoalsReport | null = null;
  let error: string | null = null;
  try {
    report = await loadGoalsReport(getStatsSource(), await getGoalStore().list(site.id), site.id, range);
  } catch (e) {
    console.error("goals query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load goals. Check the server logs.";
  }

  // No goals yet: what to say depends on who is looking and whether the site already sends custom events.
  const noGoals = report !== null && report.rows.length === 0;
  const sendsEvents = noGoals && canEdit ? (await readLastSeen(site.id, "custom_events")) instanceof Date : false;

  return (
    <>
      <PageHeader
        title="Goals"
        actions={
          <>
            {report && report.rows.some((r) => r.visitors > 0) && (
              <ShareCardButton variant="button" siteId={site.id} domain={site.domain} card="goals" dimension={null} title="Goals" rangeLabel={rangeLabel(range)} range={{ range: query.range, from: query.from, to: query.to }} />
            )}
            <RangeMenu range={range} basePath={basePath} params={query} />
          </>
        }
      >
        The actions that matter to you, like a signup or a visit to pricing, and how many visitors do them.
      </PageHeader>
      <div className="space-y-5">
        {canEdit && (
          <Card title="Add a goal" icon={<PlusIcon />} hint="A goal is a page visit or a custom event you want to count, like a sign-up or a look at pricing.">
            <div className="mt-4">
              <GoalForm siteId={site.id} />
            </div>
          </Card>
        )}
        {error || !report ? (
          <ErrorPanel>{error}</ErrorPanel>
        ) : (
          <Card title="Your goals" icon={<TargetIcon />} tone="blue" hint={`Rate is visitors who completed the goal out of ${formatCount(report.totalVisitors)} visitors (daily unique) in this period.`}>
            <GoalsTable
              report={report}
              siteId={site.id}
              canEdit={canEdit}
              detailHref={(goalId) => hrefWith(`/dashboard/${site.id}/goals/${goalId}`, { range: query.range, from: query.from, to: query.to }, {})}
              empty={<GoalsEmpty canEdit={canEdit} sendsEvents={sendsEvents} prompt={eventsSetup(site).prompt} moreHref={eventsSetup(site).everythingHref} />}
            />
          </Card>
        )}
      </div>
    </>
  );
}
