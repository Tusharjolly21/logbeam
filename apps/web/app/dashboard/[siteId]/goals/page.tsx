import { Card, ErrorPanel } from "@/components/card";
import { GoalForm } from "@/components/goal-form";
import { PlusIcon, TargetIcon } from "@/components/icons";
import { GoalsTable } from "@/components/goals-table";
import { RangePicker } from "@/components/range-picker";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatCount } from "@/lib/format";
import { getGoalStore } from "@/lib/goals";
import { loadGoalsReport, type GoalsReport } from "@/lib/goals/report";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Goals · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function GoalsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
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

  return (
    <>
      <div className="mb-5">
        <RangePicker range={range} basePath={basePath} params={query} />
      </div>
      <div className="space-y-5">
        <Card title="Add a goal" icon={<PlusIcon />} hint="A goal is a page visit or a custom event you want to count as a conversion.">
          <div className="mt-4">
            <GoalForm siteId={site.id} />
          </div>
        </Card>
        {error || !report ? (
          <ErrorPanel>{error}</ErrorPanel>
        ) : (
          <Card title="Goal conversions" icon={<TargetIcon />} tone="blue" hint={`Rate is converting visitors out of ${formatCount(report.totalVisitors)} visitors (daily unique) in this period.`}>
            <GoalsTable
              report={report}
              siteId={site.id}
              visitorsHref={(goalId) => hrefWith(`/dashboard/${site.id}/visitors`, { range: query.range, from: query.from, to: query.to }, { goal: goalId })}
            />
          </Card>
        )}
      </div>
    </>
  );
}
