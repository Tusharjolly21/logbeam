import { headers } from "next/headers";
import { PageHeader } from "@/components/shell/page-header";
import { LiveView } from "@/components/realtime/live-view";
import { ShareCardButton } from "@/components/share/share-card-button";
import { clientIp } from "@/lib/auth-core";
import { getExclusionStore } from "@/lib/exclusions";
import { getRealtimeSource, type RealtimeSnapshot } from "@/lib/realtime";
import { viewerIsExcluded } from "@/lib/realtime/own-visits";
import { RIGHT_NOW } from "@/lib/share-card/realtime-shot";
import { getSiteForPage } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const metadata = { title: "Realtime · LogBeam" };

export default async function RealtimePage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);

  // Render the first snapshot on the server so the page is useful before the first poll.
  let initial: RealtimeSnapshot | null = null;
  try {
    initial = await getRealtimeSource().snapshot(site.id, new Date());
  } catch (e) {
    console.error("realtime query failed", e);
  }
  const ownVisitsExcluded = await ownVisitsLeftOut(site.id);

  return (
    <>
      <PageHeader title="Realtime" actions={<ShareCardButton variant="button" siteId={site.id} domain={site.domain} card="realtime" dimension={null} title="Realtime" rangeLabel={RIGHT_NOW} range={{}} />}>
        Who is on the site right now, where they are and what they are doing.
      </PageHeader>
      <LiveView siteId={site.id} domain={site.domain} initial={initial} ownVisitsExcluded={ownVisitsExcluded} />
    </>
  );
}

/** Whether the site's Excluded traffic rules leave out the viewer's own visits. A failed lookup just shows no note. */
async function ownVisitsLeftOut(siteId: string): Promise<boolean> {
  try {
    const h = await headers();
    const rules = await getExclusionStore().list(siteId);
    return viewerIsExcluded(rules, { ip: clientIp(h), country: h.get("cf-ipcountry") ?? "" });
  } catch (e) {
    console.error("realtime exclusion check failed", e);
    return false;
  }
}
