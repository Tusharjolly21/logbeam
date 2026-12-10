import { ConfirmDelete } from "@/components/confirm-dialog";
import Link from "next/link";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { CalendarIcon, ClockIcon, FilterIcon, FunnelIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { FunnelChart } from "@/components/funnel-chart";
import { FunnelForm } from "@/components/funnel-form";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { Segmented } from "@/components/segmented";
import { ShareCardButton } from "@/components/share/share-card-button";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatRate, formatSpan } from "@/lib/format";
import { getFunnelStore, MAX_STEPS, MIN_STEPS } from "@/lib/funnels";
import { loadFunnelReport, type FunnelReport } from "@/lib/funnels/report";
import { windowLabel } from "@/lib/funnels/types";
import { getGoalStore } from "@/lib/goals";
import { resolveRange } from "@/lib/range";
import { rangeLabel } from "@/lib/range-label";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import { deleteFunnel } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Funnels · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function FunnelsPage({ params: route, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await route;
  const { site, role } = await getSiteForPage(siteId);
  // Viewers, and everyone on the public demo, read funnels but cannot add or delete them.
  const canEdit = role !== "viewer";
  const params = firstValues(await searchParams);
  const range = resolveRange(params, new Date(), site.timezone);
  const BASE_PATH = `/dashboard/${site.id}/funnels`;
  const [funnels, goals] = await Promise.all([getFunnelStore().list(site.id), getGoalStore().list(site.id)]);
  const selected = funnels.find((f) => f.id === params.funnel) ?? funnels[0] ?? null;

  let report: FunnelReport | null = null;
  let error: string | null = null;
  if (selected) {
    try {
      report = await loadFunnelReport(getStatsSource(), selected, site.id, range);
    } catch (e) {
      console.error("funnel query failed", e);
      error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load the funnel. Check the server logs.";
    }
  }
  const linkTo = (id: string) => hrefWith(BASE_PATH, params, { funnel: id });

  return (
    <>
      <PageHeader
        title="Funnels"
        actions={
          <>
            {selected && report && report.conversion !== null && (
              <ShareCardButton
                variant="button"
                siteId={site.id}
                domain={site.domain}
                card="funnels"
                subject={selected.id}
                dimension={null}
                title={selected.name}
                rangeLabel={rangeLabel(range)}
                range={{ range: params.range, from: params.from, to: params.to }}
              />
            )}
            <RangeMenu range={range} basePath={BASE_PATH} params={params} />
          </>
        }
      >
        Steps people take in order, like pricing then signup, and where they drop off along the way.
      </PageHeader>
      <div className={`grid items-start gap-5 ${canEdit ? "lg:grid-cols-[2fr_1fr]" : ""}`}>
        <div className="space-y-5">
          {funnels.length > 1 && (
            <Segmented label="Funnels" items={funnels.map((f) => ({ key: f.id, label: f.name, href: linkTo(f.id) }))} value={selected?.id ?? ""} />
          )}
          {!selected ? (
            <Card title="Funnels" icon={<FunnelIcon />}>
              <EmptyState icon={<FilterIcon />} title="No funnels yet">
                A funnel shows where people drop off on the way to a goal, like Pricing, then Sign up, then Paid.{" "}
                {canEdit ? "Pick its steps from your goals in the form next to this card." : "Owners, admins and members of this workspace can add one."}
              </EmptyState>
            </Card>
          ) : error || !report ? (
            <ErrorPanel>{error}</ErrorPanel>
          ) : (
            <Card
              title={selected.name}
              icon={<FunnelIcon />}
              hint={selected.windowDays <= 1 ? "A visitor counts when they do the steps in this order on the same day." : `A visitor counts when they do the steps in this order within ${selected.windowDays} days.`}
            >
              <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
                  <div>
                    <div className="text-[0.8125rem] font-medium text-muted">Finished every step</div>
                    <div className="tabular mt-1 text-[1.5rem] font-medium leading-none tracking-[-0.02em]">{formatRate(report.conversion)}</div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-muted">
                      <ClockIcon className="size-3.5" aria-hidden />
                      Average time to finish
                    </div>
                    <div className="tabular mt-1 text-[1.5rem] font-medium leading-none tracking-[-0.02em]">
                      {report.avgCompletionMs === null ? "–" : formatSpan(report.avgCompletionMs / 1000)}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-0 px-2.5 py-1 text-xs font-medium text-muted ring-1 ring-line">
                    <CalendarIcon className="size-3.5" aria-hidden />
                    {windowLabel(selected.windowDays)}
                  </span>
                </div>
                {canEdit && (
                  <ConfirmDelete
                    action={deleteFunnel}
                    title="Delete this funnel?"
                    subject={selected.name}
                    description="Its steps and chart go away. Your visitors and their activity stay, so you can build it again any time."
                    confirmLabel="Delete funnel"
                    trigger={
                      <button className="btn btn-sm gap-1.5 text-muted hover:!border-critical/40 hover:!text-critical">
                        <TrashIcon width={14} height={14} aria-hidden />
                        Delete funnel
                      </button>
                    }
                  >
                    <input type="hidden" name="siteId" value={site.id} />
                    <input type="hidden" name="id" value={selected.id} />
                  </ConfirmDelete>
                )}
              </div>
              <FunnelChart report={report} />
            </Card>
          )}
        </div>
        {canEdit && (
          <Card title="New funnel" icon={<PlusIcon />}>
            <div className="mt-4">
              {goals.length < MIN_STEPS ? (
                <p className="text-sm text-muted">
                  Funnel steps are goals. <Link href={hrefWith(`/dashboard/${site.id}/goals`, { range: params.range, from: params.from, to: params.to }, {})} className="text-accent hover:underline">Add at least {MIN_STEPS} goals</Link> first.
                </p>
              ) : (
                <FunnelForm siteId={site.id} goals={goals.map((g) => ({ id: g.id, name: g.name }))} minSteps={MIN_STEPS} maxSteps={MAX_STEPS} basePath={BASE_PATH} params={params} />
              )}
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
