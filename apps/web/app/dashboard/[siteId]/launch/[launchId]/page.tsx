import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorPanel } from "@/components/card";
import { ArrowRightIcon, TrashIcon } from "@/components/icons";
import { AutoRefresh } from "@/components/launch/auto-refresh";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { ConfirmButton } from "@/components/launch/confirm-button";
import { LaunchBody } from "@/components/launch/launch-body";
import { LaunchHero } from "@/components/launch/launch-hero";
import { RecapShare } from "@/components/launch/recap-share";
import { getCurrentWorkspace } from "@/lib/auth";
import { getLaunchStore, recapSentence, roomFor, type LaunchRoom } from "@/lib/launches";
import { shareText } from "@/lib/launches/format";
import { getSiteForPage } from "@/lib/sites";
import { deleteLaunch, endLaunch } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Launch room · LogBeam" };

/** One launch, live: re-read every 20 seconds while it runs and the tab is open. */
export default async function LaunchRoomPage({ params }: { params: Promise<{ siteId: string; launchId: string }> }) {
  const { siteId, launchId } = await params;
  const { site } = await getSiteForPage(siteId);
  const launch = await getLaunchStore().get(site.id, launchId);
  if (!launch) notFound();
  const canEdit = (await getCurrentWorkspace()).role !== "viewer";
  const now = new Date();

  let room: LaunchRoom | null = null;
  try {
    room = await roomFor(launch, site.timezone, now);
  } catch (e) {
    console.error("launch room query failed", e);
  }
  const sentence = room ? recapSentence(launch, room) : launch.name;
  const live = room?.phase === "live";
  const hidden = (
    <>
      <input type="hidden" name="siteId" value={site.id} />
      <input type="hidden" name="id" value={launch.id} />
    </>
  );

  return (
    <div className="space-y-5">
      <AutoRefresh active={room?.phase !== "ended"} seconds={live ? 20 : 60} />
      <LaunchHero
        launch={launch}
        timeZone={site.timezone}
        sentence={sentence}
        now={now}
        eyebrow={
          <Link href={`/dashboard/${site.id}/launch`} className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink">
            <ArrowRightIcon width={12} height={12} className="rotate-180" />
            All launches
          </Link>
        }
        actions={
          canEdit && (
            <div className="flex gap-2">
              {live && (
                <form action={endLaunch}>
                  {hidden}
                  <ConfirmButton confirm="Yes, end it now">End now</ConfirmButton>
                </form>
              )}
              <ConfirmDelete
                action={deleteLaunch}
                title="Delete this launch?"
                subject={launch.name}
                description="Its page and recap go away for good. The visits themselves stay in your reports."
                confirmLabel="Delete launch"
                trigger={
                  <button className="btn btn-sm gap-1.5">
                    <TrashIcon width={13} height={13} />
                    Delete
                  </button>
                }
              >
                {hidden}
              </ConfirmDelete>
            </div>
          )
        }
      />
      {!room ? (
        <ErrorPanel>Could not load this launch&apos;s numbers right now. Try again in a moment.</ErrorPanel>
      ) : (
        <LaunchBody
          launch={launch}
          room={room}
          timeZone={site.timezone}
          footer={<RecapShare siteId={site.id} launchId={launch.id} path={launch.shareToken ? `/recap/${launch.shareToken}` : null} text={shareText(launch, sentence)} canEdit={canEdit} />}
        />
      )}
    </div>
  );
}
