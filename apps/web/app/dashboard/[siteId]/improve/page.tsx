import { ErrorPanel } from "@/components/card";
import { ImproveView } from "@/components/improve/improve-view";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { firstValues } from "@/lib/dashboard/href";
import { getFunnelStore } from "@/lib/funnels";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { loadImprove, type Improve } from "@/lib/improve/load";
import { periodPhrase } from "@/lib/improve/text";
import { readLastSeen } from "@/lib/install-status";
import { resolveRange } from "@/lib/range";
import { rangeLabel } from "@/lib/range-label";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "What to improve · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Tips need data, so the page looks at a month unless another range is picked. */
const DEFAULT_RANGE = "30d";

/**
 * What to improve: a short list of things to fix or try, each worked out from the site's own numbers by fixed rules
 * (lib/improve), with what was checked and why anything was left out.
 */
export default async function ImprovePage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  // Tip links carry the range too, so the report they open counts the same days.
  const shown = { ...query, range: query.range ?? DEFAULT_RANGE };
  const range = resolveRange(shown, new Date(), site.timezone);
  const basePath = `/dashboard/${site.id}/improve`;

  let improve: Improve | null = null;
  let error: string | null = null;
  try {
    improve = await loadImprove({ stats: getStatsSource(), funnels: () => getFunnelStore().list(site.id), lastSeen: (signal) => readLastSeen(site.id, signal) }, site.id, range);
  } catch (e) {
    console.error("improve query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not work out what to improve. Check the server logs.";
  }

  return (
    <>
      <PageHeader title="What to improve" actions={<RangeMenu range={range} basePath={basePath} params={query} />}>
        Things to fix or try next, worked out from your own numbers.
      </PageHeader>
      {error || !improve ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <ImproveView improve={improve} siteId={site.id} params={shown} period={periodPhrase(rangeLabel(range))} remote={remoteIconsEnabled()} canEdit={role !== "viewer"} />
      )}
    </>
  );
}
