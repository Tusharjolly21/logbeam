import { PageHeader } from "@/components/shell/page-header";
import { LiveView } from "@/components/realtime/live-view";
import { getRealtimeSource, type RealtimeSnapshot } from "@/lib/realtime";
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

  return (
    <>
      <PageHeader title="Realtime">
        Who is on the site right now, where they are and what they are doing.
      </PageHeader>
      <LiveView siteId={site.id} domain={site.domain} initial={initial} />
    </>
  );
}
