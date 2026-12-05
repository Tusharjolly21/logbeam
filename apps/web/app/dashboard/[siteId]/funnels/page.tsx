import Link from "next/link";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { FilterIcon } from "@/components/icons";
import { FunnelChart } from "@/components/funnel-chart";
import { FunnelForm } from "@/components/funnel-form";
import { RangePicker } from "@/components/range-picker";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatRate } from "@/lib/format";
import { getFunnelStore, MAX_STEPS, MIN_STEPS } from "@/lib/funnels";
import { loadFunnelReport, type FunnelReport } from "@/lib/funnels/report";
import { getGoalStore } from "@/lib/goals";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import { deleteFunnel } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Funnels · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function FunnelsPage({ params: route, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await route;
  const { site } = await getSiteForPage(siteId);
  const params = firstValues(await searchParams);
  const range = resolveRange(params);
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
      <div className="mb-5">
        <RangePicker range={range} basePath={BASE_PATH} params={params} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-5">
          {funnels.length > 1 && (
            <nav aria-label="Funnels" className="segmented max-w-full overflow-x-auto !flex-nowrap [scrollbar-width:none] [&>*]:whitespace-nowrap">
              {funnels.map((f) => (
                <Link key={f.id} href={linkTo(f.id)} scroll={false} aria-current={f.id === selected?.id ? "page" : undefined}>
                  {f.name}
                </Link>
              ))}
            </nav>
          )}
          {!selected ? (
            <Card title="Funnels">
              <EmptyState icon={<FilterIcon />} title="No funnels yet">
                A funnel shows where visitors drop off between goals. Build one from the form next to this card.
              </EmptyState>
            </Card>
          ) : error || !report ? (
            <ErrorPanel>{error}</ErrorPanel>
          ) : (
            <Card title={selected.name} hint="Steps count in order, on the same day, per visitor.">
              <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="text-[0.8125rem] font-medium text-muted">Overall conversion</div>
                  <div className="tabular font-display text-[2rem] font-semibold leading-none tracking-tight">{formatRate(report.conversion)}</div>
                </div>
                <form action={deleteFunnel}>
                  <input type="hidden" name="siteId" value={site.id} />
                  <input type="hidden" name="id" value={selected.id} />
                  <button type="submit" className="btn btn-danger btn-sm">
                    Delete funnel
                  </button>
                </form>
              </div>
              <FunnelChart report={report} />
            </Card>
          )}
        </div>
        <Card title="New funnel">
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
      </div>
    </>
  );
}
