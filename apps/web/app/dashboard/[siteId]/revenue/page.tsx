import Link from "next/link";
import { AttributionDrawer } from "@/components/attribution-drawer";
import { AttributionTable, UNKNOWN_LABEL } from "@/components/attribution-table";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { dimensionMark } from "@/components/dimension-mark";
import { BagIcon, CardIcon, CoinIcon, RouteIcon } from "@/components/icons";
import { PurchasingJourneysTable } from "@/components/purchasing-journeys-table";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { RevenueSummaryCard } from "@/components/revenue-summary";
import { Segmented } from "@/components/segmented";
import { ShareCardButton } from "@/components/share/share-card-button";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { PAGE_SIZE, parseLimit } from "@/lib/dashboard/limit";
import { resolveRange } from "@/lib/range";
import { rangeLabel } from "@/lib/range-label";
import { decodeRow, encodeRow, ROW_PARAM } from "@/lib/revenue/drilldown";
import { loadRevenue, type RevenueReport } from "@/lib/revenue/load";
import { latestRates } from "@/lib/revenue/rates";
import { isAttributionBy, type AttributionBy } from "@/lib/revenue/types";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { SetupSteps } from "@/components/install/setup-steps";
import { revenueSetup } from "@/lib/install/setup-props";
import { getStatsSource } from "@/lib/stats";
import { peopleOfVisitors } from "@/lib/realtime";
import { RevenueWaiting } from "@/components/revenue-waiting";
import { readRevenueEmptyState } from "@/lib/revenue/read-readiness";
import { LANDING_MONEY_LIMIT, landedRate } from "@/lib/revenue/landing";
import type { Row } from "@/lib/stats/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Revenue · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const BY_LABEL: Record<AttributionBy, string> = { source: "Source", landing: "Landing page", campaign: "Campaign" };

export default async function RevenuePage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const revenue = revenueSetup(site);
  const query = firstValues(await searchParams);
  const range = resolveRange(query, new Date(), site.timezone);
  const limit = parseLimit(query.limit);
  const by: AttributionBy = isAttributionBy(query.by) ? query.by : "source";
  const tab = query.tab === "attribution" ? "attribution" : "journeys";
  // The drill-down belongs to the attribution tab, so a stale `row` on the journeys tab is ignored.
  const row = tab === "attribution" ? decodeRow(query[ROW_PARAM]) : null;
  const basePath = `/dashboard/${site.id}`;
  const here = `${basePath}/revenue`;

  let report: RevenueReport | null = null;
  let landed: Row[] | null = null;
  let error: string | null = null;
  try {
    const store = getStatsSource();
    [report, landed] = await Promise.all([
      loadRevenue(store, site.id, range, { by, limit, row, rates: latestRates }),
      // Landing pages also show how many of their visitors bought: out of the Entry pages count.
      by === "landing" ? store.breakdown(site.id, range, "entry_page", LANDING_MONEY_LIMIT) : null,
    ]);
  } catch (e) {
    console.error("revenue query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load revenue. Check the server logs.";
  }
  const noRevenue = report !== null && report.summary.currency === "" && report.previous.currency === "";
  const more = report !== null && report.journeys.length > limit;
  const empty = noRevenue ? await readRevenueEmptyState(site.id) : null;
  // Buyers who signed in on the device they paid from are named by their account when the provider said nothing.
  const buyers = report && tab === "journeys" ? await peopleOfVisitors(site.id, report.journeys.slice(0, limit).map((j) => j.purchase.visitorId)) : {};

  return (
    <>
      <PageHeader
        title="Revenue"
        actions={
          <>
            {report && !noRevenue && (
              <ShareCardButton variant="button" siteId={site.id} domain={site.domain} card="revenue" dimension={null} title="Revenue" rangeLabel={rangeLabel(range)} range={{ range: query.range, from: query.from, to: query.to }} />
            )}
            <Link href={hrefWith(`${basePath}/buyers`, { range: query.range, from: query.from, to: query.to }, {})} className="btn h-9 gap-2 !px-3">
              <BagIcon className="text-muted" />
              What makes people buy
            </Link>
            <RangeMenu range={range} basePath={here} params={{ ...query, limit: undefined }} />
          </>
        }
      >
        What you earned, who paid, and which visits led to each sale.
      </PageHeader>
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : empty?.kind === "waiting" ? (
        <RevenueWaiting
          listening={empty.listening}
          unfinished={empty.unfinished}
          keySince={empty.keySince}
          timeZone={site.timezone}
          prompt={revenue.prompt}
          settingsPath={revenue.settingsPath ?? ""}
        />
      ) : noRevenue ? (
        <div className="card">
          <SetupSteps
            icon={<CardIcon />}
            title="No revenue yet"
            prompt={revenue.prompt}
            moreHref={revenue.everythingHref}
            promptHint="It finds how your site takes payments: Stripe, Dodo, Polar or your own checkout."
            turnOn={site.mode === "product" ? null : { siteId: site.id, canEdit: role !== "viewer" }}
            finish={{ title: "Finish in LogBeam", hint: "Connect your payment provider, or create a revenue key. Your agent says which.", href: revenue.settingsPath ?? "", label: "Open settings" }}
          >
            See what you earn, and which pages, sources and campaigns bring paying customers.
          </SetupSteps>
        </div>
      ) : (
        <div className="space-y-5">
          <RevenueSummaryCard summary={report.summary} previous={report.previous} />
          <Card
            title={tab === "journeys" ? "Purchasing journeys" : "Attribution"}
            icon={tab === "journeys" ? <RouteIcon /> : <CoinIcon />}
            tone="green"
            tabs={[
              { label: "Purchasing journeys", href: hrefWith(here, query, { tab: null, limit: null, [ROW_PARAM]: null }), active: tab === "journeys" },
              { label: "Attribution", href: hrefWith(here, query, { tab: "attribution", limit: null, [ROW_PARAM]: null }), active: tab === "attribution" },
            ]}
          >
            {tab === "journeys" ? (
              <>
                <PurchasingJourneysTable rows={report.journeys.slice(0, limit)} people={buyers} basePath={basePath} query={query} timeZone={clock.zone} />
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
                <div className="mt-4">
                  <Segmented
                    label="Attribute revenue to"
                    items={(Object.keys(BY_LABEL) as AttributionBy[]).map((b) => ({ key: b, label: BY_LABEL[b], href: hrefWith(here, query, { tab: "attribution", by: b === "source" ? null : b, [ROW_PARAM]: null }) }))}
                    value={by}
                  />
                </div>
                <AttributionTable
                  rows={report.attribution}
                  keyLabel={BY_LABEL[by]}
                  unknownLabel={UNKNOWN_LABEL[by]}
                  currency={report.summary.currency}
                  mark={by === "source" ? (k) => dimensionMark("source", k, { remote: remoteIconsEnabled() }) : undefined}
                  href={(k) => hrefWith(here, query, { [ROW_PARAM]: encodeRow(k) })}
                  rate={landed ? landedRate(report.attribution, landed) : undefined}
                />
                <p className="mt-4 text-xs leading-relaxed text-muted">
                  Net revenue goes to the buyer&apos;s first page view in the 30 days before they paid. Refunds count against the same row. Click a row to see who its buyers were.
                  {landed && " Bought is the paying customers out of the visitors who landed on that page in this period."}
                </p>
              </>
            )}
          </Card>
        </div>
      )}
      {report?.detail && row !== null && (
        <AttributionDrawer
          title={row || UNKNOWN_LABEL[by]}
          byLabel={BY_LABEL[by]}
          by={by}
          detail={report.detail}
          currency={report.summary.currency}
          closeHref={hrefWith(here, query, { [ROW_PARAM]: null })}
        />
      )}
    </>
  );
}
