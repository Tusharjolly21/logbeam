import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { AlertIcon, BrokenLinkIcon, FormIcon, RageClickIcon } from "@/components/icons";
import { SetupSteps } from "@/components/install/setup-steps";
import { Kpi, KpiStrip } from "@/components/kpi";
import { BrokenPagesCard, FormsCard, RageClicksCard } from "@/components/problems/problem-cards";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { firstValues } from "@/lib/dashboard/href";
import { emptyReport } from "@/lib/dashboard/last-seen";
import { formatCount, formatRate } from "@/lib/format";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { readLastSeen } from "@/lib/install-status";
import { problemsSetup } from "@/lib/install/setup-props";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import { leftRate, problemsReport, type ProblemsReport } from "@/lib/stats/problems";

export const dynamic = "force-dynamic";
export const metadata = { title: "Problems · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Rows per list. */
const LIMIT = 20;

const isEmpty = (r: ProblemsReport) => r.notFound.pages.length === 0 && r.rage.spots.length === 0 && r.forms.forms.length === 0;

/**
 * Problems: where the site is broken or annoying, from the optional problems add-on. Pages that were not found and who
 * links to them, rage clicks, and forms people start but leave.
 */
export default async function ProblemsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const range = resolveRange(query, new Date(), site.timezone);
  const basePath = `/dashboard/${site.id}/problems`;

  let report: ProblemsReport | null = null;
  let error: string | null = null;
  try {
    report = problemsReport(await getStatsSource().problemGroups(site.id, range), LIMIT);
  } catch (e) {
    console.error("problems query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load problems. Check the server logs.";
  }
  // Nothing at all in this period: only a site whose add-on never sent anything is asked to set it up.
  const empty = report && isEmpty(report) ? emptyReport(await readLastSeen(site.id, "problem"), site.timezone) : null;
  const setup = problemsSetup(site);

  return (
    <>
      <PageHeader title="Problems" actions={<RangeMenu range={range} basePath={basePath} params={query} />}>
        Where visitors hit a broken page, click again and again, or give up on a form.
      </PageHeader>
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : empty?.kind === "quiet" ? (
        <Card title="Problems" icon={<AlertIcon />}>
          <EmptyState icon={<AlertIcon />} title="No problems in this period">
            The last one came in on {empty.lastDay}. Try a longer date range.
          </EmptyState>
        </Card>
      ) : empty ? (
        <Card title="Problems" icon={<AlertIcon />}>
          <SetupSteps
            icon={<AlertIcon />}
            title={empty.neverSeen ? "Not watching for problems yet" : "No problems in this period"}
            prompt={setup.prompt}
            moreHref={setup.everythingHref}
            promptHint="It adds one small script next to LogBeam's. Under 2 KB, never counted toward your plan, and it never reads what people type."
            byHand={<CodeBlock label="Next to your LogBeam script tag" text={setup.tag} />}
          >
            Find pages that are not found and who links to them, buttons people click again and again, and forms they give up on.
          </SetupSteps>
        </Card>
      ) : (
        <div className="space-y-5">
          <KpiStrip columns={3} standalone stack>
            <Kpi label="Visits to broken pages" icon={<BrokenLinkIcon />} value={formatCount(report.notFound.hits)} change={null} />
            <Kpi label="Rage clicks" icon={<RageClickIcon />} value={formatCount(report.rage.bursts)} change={null} hint="Bursts of 3 or more quick clicks on the same spot" />
            <Kpi
              label="Forms left"
              icon={<FormIcon />}
              value={report.forms.started ? formatRate(leftRate(report.forms)) : "–"}
              change={null}
              hint={report.forms.started ? `${formatCount(report.forms.left)} of ${formatCount(report.forms.started)} started forms were left without sending` : "No forms started in this period"}
            />
          </KpiStrip>
          <BrokenPagesCard report={report.notFound} siteDomain={site.domain} timeZone={site.timezone} remote={remoteIconsEnabled()} />
          <div className="grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <RageClicksCard report={report.rage} siteDomain={site.domain} />
            <FormsCard report={report.forms} siteDomain={site.domain} />
          </div>
        </div>
      )}
    </>
  );
}
