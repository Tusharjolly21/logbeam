import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { ArrowRightIcon, RocketIcon } from "@/components/icons";
import { LaunchForm } from "@/components/launch/launch-form";
import { LaunchList, type LaunchListItem } from "@/components/launch/launch-list";
import { getGoalStore } from "@/lib/goals";
import { getLaunchStore, phaseOf } from "@/lib/launches";
import { launchRange } from "@/lib/launches/room";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Launch · LogBeam" };

/** How many launches the list counts visitors for; older ones still open from the list. */
const COUNTED = 20;

export default async function LaunchesPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const canEdit = role !== "viewer";
  const now = new Date();

  let items: LaunchListItem[] | null = null;
  let goals: { id: string; name: string; kind: string; match: string }[] = [];
  try {
    const [launches, allGoals] = await Promise.all([getLaunchStore().list(site.id), getGoalStore().list(site.id)]);
    goals = allGoals;
    const stats = getStatsSource();
    items = await Promise.all(
      launches.map(async (l, i) => {
        const phase = phaseOf(l, now);
        const visitors = i < COUNTED && phase !== "upcoming" ? (await stats.summary(site.id, launchRange(l, now, site.timezone))).visitors : null;
        return { id: l.id, name: l.name, platform: l.platform, startsAt: l.startsAt.toISOString(), endsAt: l.endsAt.toISOString(), phase, visitors, shared: l.shareToken !== null };
      }),
    );
  } catch (e) {
    console.error("launch list failed", e);
  }
  const signup = goals.find((g) => g.kind === "event" && /sign.?up/i.test(g.match)) ?? null;
  const live = items?.find((l) => l.phase === "live") ?? null;

  return (
    <div className="space-y-5">
      <PageHeader title="Launch">
        Watch a launch live: visitors by the minute, where they came from and who signed up.
      </PageHeader>
      {live && (
        <Link href={`/dashboard/${site.id}/launch/${live.id}`} className="card group relative flex items-center justify-between gap-4 overflow-hidden p-4 transition-shadow hover:shadow-[0_0_0_1.5px_var(--accent)]">
          <span aria-hidden className="anim-beam pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--accent)_10%,transparent),transparent)]" />
          <span className="relative flex min-w-0 items-center gap-3">
            <span className="relative flex size-2.5 shrink-0">
              <span className="live-ping absolute inline-flex size-full rounded-full bg-critical" />
              <span className="relative inline-flex size-2.5 rounded-full bg-critical" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold uppercase tracking-wide text-critical">Live now</span>
              <span className="block truncate font-medium">{live.name}</span>
            </span>
          </span>
          <span className="relative inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-accent">
            Open the room
            <ArrowRightIcon width={14} height={14} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      )}
      {canEdit && (
        <Card title="Start a launch" icon={<RocketIcon />} tone="orange" hint="Launch day, watched live: visitors by the minute, where they come from and how many sign up. Afterwards, a recap you can share.">
          <div className="mt-4">
            <LaunchForm siteId={site.id} goals={goals.map((g) => ({ id: g.id, name: g.name }))} defaultGoalId={signup?.id ?? null} />
          </div>
        </Card>
      )}
      {!items ? (
        <ErrorPanel>Could not load launches right now. Try again in a moment.</ErrorPanel>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState icon={<RocketIcon />} title="No launches yet">
            Posting on Product Hunt, Hacker News or X? Start a launch when it goes up and keep the room open: it updates by itself.
          </EmptyState>
        </div>
      ) : (
        <LaunchList siteId={site.id} items={items} timeZone={clock.zone} />
      )}
    </div>
  );
}
