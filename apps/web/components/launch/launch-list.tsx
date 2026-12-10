import Link from "next/link";
import { formatCount } from "@/lib/format";
import { windowLabel } from "@/lib/launches/format";
import type { Phase } from "@/lib/launches/room";
import type { Platform } from "@/lib/launches/types";
import { ArrowRightIcon, CheckIcon, PeopleIcon, RocketIcon, ShareIcon, TimerIcon } from "../icons";
import { SectionTitle } from "../section-title";
import { PlatformMark } from "./platform-mark";

export interface LaunchListItem {
  id: string;
  name: string;
  platform: Platform;
  startsAt: string;
  endsAt: string;
  phase: Phase;
  /** Visitors so far; null when not counted (upcoming, or past the first rows). */
  visitors: number | null;
  shared: boolean;
}

function PhaseChip({ phase }: { phase: Phase }) {
  if (phase === "live")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-critical/25 bg-critical/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-critical">
        <span className="relative flex size-1.5">
          <span className="live-ping absolute inline-flex size-full rounded-full bg-critical" />
          <span className="relative inline-flex size-1.5 rounded-full bg-critical" />
        </span>
        Live
      </span>
    );
  return phase === "upcoming" ? (
    <span className="chip !text-accent">
      <TimerIcon width={12} height={12} />
      Scheduled
    </span>
  ) : (
    <span className="chip">
      <CheckIcon width={12} height={12} />
      Ended
    </span>
  );
}

/** Every launch of the site, newest first, each row rising in after the one above it. */
export function LaunchList({ siteId, items, timeZone }: { siteId: string; items: LaunchListItem[]; timeZone: string }) {
  return (
    <section className="card p-5">
      <SectionTitle icon={<RocketIcon />} tone="orange">
        Launches
      </SectionTitle>
      <ul className="mt-3 divide-y divide-line">
        {items.map((l, i) => (
          <li key={l.id} className="anim-rise" style={{ ["--delay" as string]: `${Math.min(i, 8) * 50}ms` }}>
            <Link href={`/dashboard/${siteId}/launch/${l.id}`} className="row-hover group -mx-2 flex items-center gap-3 rounded-xl px-2 py-3">
              <PlatformMark platform={l.platform} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium">{l.name}</span>
                  <PhaseChip phase={l.phase} />
                  {l.shared && (
                    <span className="chip hidden sm:inline-flex">
                      <ShareIcon width={12} height={12} />
                      Recap shared
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-muted sm:truncate">{windowLabel({ startsAt: new Date(l.startsAt), endsAt: new Date(l.endsAt) }, timeZone)}</span>
              </span>
              {l.visitors !== null && (
                <span className="inline-flex shrink-0 items-center gap-1.5 text-sm tabular-nums">
                  <PeopleIcon width={13} height={13} className="text-muted" />
                  {formatCount(l.visitors)}
                </span>
              )}
              <ArrowRightIcon width={14} height={14} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
