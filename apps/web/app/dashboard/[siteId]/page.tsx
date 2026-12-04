import Link from "next/link";
import { BarList } from "@/components/bar-list";
import { OverviewChart } from "@/components/overview-chart";
import { RangePicker } from "@/components/range-picker";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource, loadOverview } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function SiteOverviewPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const sp = await searchParams;
  const range = resolveRange({ range: one(sp.range), from: one(sp.from), to: one(sp.to) });
  const basePath = `/dashboard/${site.id}`;

  let overview: Awaited<ReturnType<typeof loadOverview>> | null = null;
  let error: string | null = null;
  try {
    overview = await loadOverview(getStatsSource(), site.id, range);
  } catch (e) {
    console.error("dashboard query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load analytics data. Check the server logs.";
  }
  const empty = overview && overview.summary.pageviews === 0 && overview.previous.pageviews === 0;

  return (
    <>
      <div className="mb-4">
        <RangePicker range={range} basePath={basePath} />
      </div>

      {empty && (
        <div className="mb-4 rounded-xl border border-accent/30 bg-accent/5 p-4 text-sm">
          <span className="font-medium">No pageviews from {site.domain} in this period.</span>{" "}
          <span className="text-muted">If you just added the site, paste the tracking script into your pages.</span>{" "}
          <Link href={`${basePath}/settings`} className="text-accent hover:underline">
            Get the install snippet
          </Link>
        </div>
      )}

      {error || !overview ? (
        <div role="alert" className="rounded-xl border border-line bg-surface-1 p-8 text-center text-sm text-critical">
          {error}
        </div>
      ) : (
        <div className="space-y-4">
          <OverviewChart series={overview.series} summary={overview.summary} previous={overview.previous} interval={range.interval} />
          <div className="grid gap-4 md:grid-cols-2">
            <BarList title="Top pages" keyLabel="Page" rows={overview.topPages} emptyKey="(unknown)" />
            <BarList title="Top referrers" keyLabel="Source" rows={overview.topReferrers} emptyKey="Direct / none" />
          </div>
        </div>
      )}
    </>
  );
}
