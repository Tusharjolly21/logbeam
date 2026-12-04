import { Card } from "@/components/card";
import { GoalForm } from "@/components/goal-form";
import { GoalsTable } from "@/components/goals-table";
import { RangePicker } from "@/components/range-picker";
import { firstValues } from "@/lib/dashboard/href";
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
  const range = resolveRange(query);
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
      <div className="mb-4">
        <RangePicker range={range} basePath={basePath} params={query} />
      </div>
      <div className="space-y-4">
        <Card title="Add a goal">
          <div className="mt-3">
            <GoalForm siteId={site.id} />
          </div>
        </Card>
        {error || !report ? (
          <div role="alert" className="rounded-xl border border-line bg-surface-1 p-8 text-center text-sm text-critical">
            {error}
          </div>
        ) : (
          <Card title="Goal conversions">
            <p className="mt-1 text-xs text-muted">Rate is converting visitors out of {formatCount(report.totalVisitors)} visitors (daily unique) in this period.</p>
            <GoalsTable report={report} siteId={site.id} />
          </Card>
        )}
      </div>
    </>
  );
}
