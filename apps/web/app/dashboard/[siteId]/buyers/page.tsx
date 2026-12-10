import Link from "next/link";
import { BuyerBars, PurchaseTimes } from "@/components/buyers/buyer-charts";
import { BigFigure, EventsBeforeBuying, RankCard, ShareSentence } from "@/components/buyers/buyer-cards";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { BagIcon, BoltIcon, CalendarIcon, ClockIcon, CoinIcon, EnterIcon, FlagIcon, LinkIcon, RouteIcon } from "@/components/icons";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatCount, formatRate } from "@/lib/format";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { resolveRange } from "@/lib/range";
import { blockLabel, loadBuyerInsights, MAX_INSIGHT_PURCHASES, WEEKDAYS, type BuyerInsights } from "@/lib/revenue/insights";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "What makes people buy · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** "3 days", "1 day", "under a day". */
function daysText(days: number): string {
  if (days < 1) return "under a day";
  const d = Math.round(days);
  return `${d} day${d === 1 ? "" : "s"}`;
}

export default async function BuyersPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const range = resolveRange(query, new Date(), site.timezone);
  const here = `/dashboard/${site.id}/buyers`;
  const remote = remoteIconsEnabled();

  let insights: BuyerInsights | null = null;
  let error: string | null = null;
  try {
    insights = await loadBuyerInsights(getStatsSource(), site.id, range, site.timezone);
  } catch (e) {
    console.error("buyer insights query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load purchases. Check the server logs.";
  }

  return (
    <>
      <PageHeader title="What makes people buy" actions={<RangeMenu range={range} basePath={here} params={query} />}>
        Patterns behind this period&apos;s purchases: who buys, how long they take, where they come from and what they do first.
      </PageHeader>
      {error ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : !insights ? (
        <div className="card">
          <EmptyState
            icon={<BagIcon />}
            title="No purchases in this period"
            action={
              <Link href={hrefWith(`/dashboard/${site.id}/revenue`, { range: query.range, from: query.from, to: query.to }, {})} className="btn btn-sm">
                Open Revenue
              </Link>
            }
          >
            Once purchases come in, this page shows what buyers have in common. Try a longer date range, or set up revenue first.
          </EmptyState>
        </div>
      ) : (
        <Insights insights={insights} remote={remote} />
      )}
    </>
  );
}

function Insights({ insights: x, remote }: { insights: BuyerInsights; remote: boolean }) {
  const peak = x.peak;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-3">
        <ShareSentence dimension="device" rows={x.devices} currency={x.currency} remote={remote} />
        <ShareSentence dimension="os" rows={x.os} currency={x.currency} remote={remote} />
        <ShareSentence dimension="browser" rows={x.browsers} currency={x.currency} remote={remote} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <BigFigure icon={<EnterIcon />} value={formatRate(x.buyers > 0 ? x.firstVisitBuyers / x.buyers : 0)}>
          of buyers paid on their first visit ({formatCount(x.firstVisitBuyers)} of {formatCount(x.buyers)})
        </BigFigure>
        <Card title="Visits to purchase" icon={<RouteIcon />} hint="Visits each buyer made up to their first purchase, counted over the 30 days before it.">
          <BuyerBars buckets={x.visitsToPurchase} total={x.buyers} label="Buyers by visits to purchase" />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title="Time to purchase" icon={<CalendarIcon />} hint="Time from a buyer's first visit (up to 30 days before) to their first purchase.">
          <BuyerBars buckets={x.daysToPurchase} total={x.buyers} label="Buyers by time to purchase" />
        </Card>
        <BigFigure icon={<ClockIcon />} value={x.medianDays === null ? "–" : daysText(x.medianDays)}>
          median from first visit to first purchase
        </BigFigure>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <RankCard title="Sources that bring buyers" icon={<LinkIcon />} dimension="source" byRevenue={x.sourcesByRevenue} byRate={x.sourcesByRate} currency={x.currency} remote={remote} />
        <RankCard title="Countries that buy" icon={<FlagIcon />} dimension="country" byRevenue={x.countriesByRevenue} byRate={x.countriesByRate} currency={x.currency} remote={remote} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <EventsBeforeBuying rows={x.events} icon={<BoltIcon />} />
        <Card title="When people buy" icon={<CoinIcon />} hint={peak ? `Most purchases on ${WEEKDAYS[peak.weekday]} between ${blockLabel(peak.block)}, in the site's time zone.` : "In the site's time zone."}>
          <PurchaseTimes times={x.times} />
        </Card>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        Based on {formatCount(x.purchases)} paid purchases from {formatCount(x.buyers)} buyers in {x.currency}
        {x.partial ? `, the newest ${formatCount(MAX_INSIGHT_PURCHASES)} of the period` : ""}. Refunds are not taken off here; the Revenue page has net figures.
      </p>
    </div>
  );
}
