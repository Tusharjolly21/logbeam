import Link from "next/link";
import { AttributionTable } from "@/components/attribution-table";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { CardIcon } from "@/components/icons";
import { PurchasingJourneysTable } from "@/components/purchasing-journeys-table";
import { RangePicker } from "@/components/range-picker";
import { RevenueSummaryCard } from "@/components/revenue-summary";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { PAGE_SIZE, parseLimit } from "@/lib/dashboard/limit";
import { resolveRange } from "@/lib/range";
import { loadRevenue, type RevenueReport } from "@/lib/revenue/load";
import { isAttributionBy, type AttributionBy } from "@/lib/revenue/types";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Revenue · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const BY_LABEL: Record<AttributionBy, string> = { source: "Source", landing: "Landing page", campaign: "Campaign" };

export default async function RevenuePage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const range = resolveRange(query);
  const limit = parseLimit(query.limit);
  const by: AttributionBy = isAttributionBy(query.by) ? query.by : "source";
  const tab = query.tab === "attribution" ? "attribution" : "journeys";
  const basePath = `/dashboard/${site.id}`;
  const here = `${basePath}/revenue`;

  let report: RevenueReport | null = null;
  let error: string | null = null;
  try {
    report = await loadRevenue(getStatsSource(), site.id, range, { by, limit });
  } catch (e) {
    console.error("revenue query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load revenue. Check the server logs.";
  }
  const noRevenue = report !== null && report.summary.currency === "" && report.previous.currency === "";
  const more = report !== null && report.journeys.length > limit;

  return (
    <>
      <div className="mb-5">
        <RangePicker range={range} basePath={here} params={{ ...query, limit: undefined }} />
      </div>
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : noRevenue ? (
        <div className="card">
          <EmptyState
            icon={<CardIcon />}
            title="No revenue yet"
            action={
              <Link href={`${basePath}/settings`} className="btn btn-primary btn-sm">
                Set up revenue
              </Link>
            }
          >
            Send a purchase from your server whenever someone pays, and LogBeam shows what you earned, who paid and which visits led to it. Revenue needs Product mode, so a payment can be matched to the visitor who made it.
          </EmptyState>
        </div>
      ) : (
        <div className="space-y-5">
          <RevenueSummaryCard summary={report.summary} previous={report.previous} />
          <Card
            title={tab === "journeys" ? "Purchasing journeys" : "Attribution"}
            tabs={[
              { label: "Purchasing journeys", href: hrefWith(here, query, { tab: null, limit: null }), active: tab === "journeys" },
              { label: "Attribution", href: hrefWith(here, query, { tab: "attribution", limit: null }), active: tab === "attribution" },
            ]}
          >
            {tab === "journeys" ? (
              <>
                <PurchasingJourneysTable rows={report.journeys.slice(0, limit)} basePath={basePath} query={query} />
                {more && (
                  <div className="mt-4 text-center">
                    <Link href={hrefWith(here, query, { limit: String(limit + PAGE_SIZE) })} scroll={false} className="btn btn-sm">
                      Load more purchases
                    </Link>
                  </div>
                )}
              </>
            ) : (
              <>
                <nav aria-label="Attribute revenue to" className="segmented mt-4">
                  {(Object.keys(BY_LABEL) as AttributionBy[]).map((b) => (
                    <Link
                      key={b}
                      href={hrefWith(here, query, { tab: "attribution", by: b === "source" ? null : b })}
                      scroll={false}
                      aria-current={b === by ? "true" : undefined}
                    >
                      {BY_LABEL[b]}
                    </Link>
                  ))}
                </nav>
                <AttributionTable rows={report.attribution} by={by} currency={report.summary.currency} />
                <p className="mt-4 text-xs leading-relaxed text-muted">
                  Net revenue goes to the buyer&apos;s first page view in the 30 days before they paid. Refunds count against the same row.
                </p>
              </>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
