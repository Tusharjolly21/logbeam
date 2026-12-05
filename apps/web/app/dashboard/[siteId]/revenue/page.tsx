import Link from "next/link";
import { AttributionTable } from "@/components/attribution-table";
import { Card } from "@/components/card";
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
      <div className="mb-4">
        <RangePicker range={range} basePath={here} params={{ ...query, limit: undefined }} />
      </div>
      {error || !report ? (
        <div role="alert" className="rounded-xl border border-line bg-surface-1 p-8 text-center text-sm text-critical">
          {error}
        </div>
      ) : noRevenue ? (
        <div className="rounded-xl border border-line bg-surface-1 p-8 text-center">
          <h2 className="text-base font-semibold">No revenue yet</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
            Send a purchase from your server whenever someone pays, and LogBeam shows what you earned, who paid and which visits led to it. Revenue needs{" "}
            <Link href={`${basePath}/settings`} className="text-accent hover:underline">
              Product mode
            </Link>
            , so a payment can be matched to the visitor who made it.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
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
                    <Link href={hrefWith(here, query, { limit: String(limit + PAGE_SIZE) })} scroll={false} className="text-sm text-accent hover:underline">
                      Load more purchases
                    </Link>
                  </div>
                )}
              </>
            ) : (
              <>
                <nav aria-label="Attribute revenue to" className="mt-3 flex flex-wrap gap-1 text-xs">
                  {(Object.keys(BY_LABEL) as AttributionBy[]).map((b) => (
                    <Link
                      key={b}
                      href={hrefWith(here, query, { tab: "attribution", by: b === "source" ? null : b })}
                      scroll={false}
                      aria-current={b === by ? "true" : undefined}
                      className={`rounded px-2 py-1 ${b === by ? "bg-accent/10 font-medium text-accent" : "text-muted hover:text-ink"}`}
                    >
                      {BY_LABEL[b]}
                    </Link>
                  ))}
                </nav>
                <AttributionTable rows={report.attribution} by={by} currency={report.summary.currency} />
                <p className="mt-3 text-xs text-muted">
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
