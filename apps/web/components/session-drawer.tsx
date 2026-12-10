import Link from "next/link";
import type { ReactNode } from "react";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatSpan } from "@/lib/format";
import { visitorWho, type KnownPerson } from "@/lib/journeys/who";
import type { JourneyVisit } from "@/lib/journeys/types";
import type { SessionRow } from "@/lib/stats/types";
import { Drawer } from "./drawer";
import { Visit } from "./journey-view";
import { SourceMark } from "./source-mark";
import { TechMarks } from "./tech-marks";
import { VisitorAvatar } from "./visitor-avatar";

function Fact({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  );
}

/** One session in the drawer (`?session=`): where it came from, on what, and its steps in order. */
export function SessionDrawer({
  session,
  visit,
  longest,
  closeHref,
  journeyHref,
  timeZone,
  person,
  siteDomain,
}: {
  session: SessionRow;
  visit: JourneyVisit | null;
  longest: number;
  closeHref: string;
  journeyHref: string;
  timeZone: string;
  /** The signed-in person behind the visitor, if any. */
  person?: KnownPerson;
  /** The site's domain: pages get a small icon that opens them there. */
  siteDomain?: string;
}) {
  const who = visitorWho(session.visitorId, person);
  const flag = countryFlag(session.country);
  return (
    <Drawer
      label="Session"
      closeHref={closeHref}
      header={
        <div className="flex min-w-0 items-center gap-3">
          <VisitorAvatar label={who.avatarSeed} size={36} />
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-semibold tracking-tight">{who.name}</h2>
            <p className="text-xs text-muted">
              {session.pageviews} {session.pageviews === 1 ? "page view" : "page views"}
              {session.events > 0 && ` · ${session.events} ${session.events === 1 ? "event" : "events"}`} · {formatSpan(session.durationSeconds)}
            </p>
          </div>
        </div>
      }
    >
      <dl className="card grid grid-cols-2 gap-x-4 gap-y-3 p-4">
        <Fact label="Source">
          <span className="flex min-w-0 items-center gap-1.5">
            <SourceMark referrer={session.source} />
            <span className="truncate">{session.source || "Direct"}</span>
          </span>
        </Fact>
        <Fact label="Landed on">{session.entryPath || "–"}</Fact>
        <Fact label="UTM source">{session.utmSource || "–"}</Fact>
        <Fact label="Medium">{session.utmMedium || "–"}</Fact>
        <Fact label="Campaign">{session.utmCampaign || "–"}</Fact>
        <Fact label="Left from">{session.exitPath || "–"}</Fact>
        <Fact label="Using" wide>
          <TechMarks browser={session.browser} os={session.os} device={session.device} labels />
        </Fact>
        <Fact label="Country">{session.country ? `${flag} ${countryName(session.country)}` : "–"}</Fact>
      </dl>
      {visit ? <Visit visit={visit} longest={longest} timeZone={timeZone} siteDomain={siteDomain} /> : <p className="text-sm text-muted">The steps of this session could not be found.</p>}
      <Link href={journeyHref} className="inline-flex text-sm font-medium text-accent hover:underline">
        See this visitor&apos;s whole journey →
      </Link>
    </Drawer>
  );
}
