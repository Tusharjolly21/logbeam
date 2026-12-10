import { Card, ErrorPanel } from "@/components/card";
import { GoalForm } from "@/components/goal-form";
import { FlagIcon, PlusIcon, TargetIcon } from "@/components/icons";
import { CodeBlock } from "@/components/code-block";
import { SetupSteps } from "@/components/install/setup-steps";
import { TRACK_CALL } from "@/lib/install/feature-prompts";
import { eventsSetup } from "@/lib/install/setup-props";
import { GoalsTable } from "@/components/goals-table";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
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

  return (
    <>
      <PageHeader title="Goals" actions={<RangeMenu range={range} basePath={basePath} params={query} />}>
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
              empty={
                <SetupSteps
                  icon={<FlagIcon />}
                  title="No goals yet"
                  prompt={eventsSetup(site).prompt}
                  moreHref={eventsSetup(site).everythingHref}
                  promptHint="It finds your key actions, like sign-ups and checkouts, and tracks each one."
                  byHand={
                    <>
                      <CodeBlock label="Where the action succeeds" text={TRACK_CALL} />
                      <p className="text-xs leading-relaxed text-muted">Then add the event&apos;s name as a goal above.</p>
                    </>
                  }
                >
                  A goal counts the visitors who do something that matters, like signing up or buying. Pick a page above, or let your coding agent track the actions you care about.
                </SetupSteps>
              }
            />
          </Card>
        )}
      </div>
    </>
  );
}
