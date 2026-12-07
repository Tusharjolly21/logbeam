import Link from "next/link";
import type { ReactNode } from "react";
import { countryFlag, countryName, dimensionLabel } from "@/lib/dashboard/labels";
import { formatSpan } from "@/lib/format";
import { visitorLabel } from "@/lib/journeys/label";
import type { JourneyVisit } from "@/lib/journeys/types";
import type { SessionRow } from "@/lib/stats/types";
import { Drawer } from "./drawer";
import { Visit } from "./journey-view";
import { VisitorAvatar } from "./visitor-avatar";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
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
}: {
  session: SessionRow;
  visit: JourneyVisit | null;
  longest: number;
  closeHref: string;
  journeyHref: string;
  timeZone: string;
}) {
  const label = visitorLabel(session.visitorId);
  const flag = countryFlag(session.country);
  return (
    <Drawer
      label="Session"
      closeHref={closeHref}
      header={
        <div className="flex min-w-0 items-center gap-3">
          <VisitorAvatar label={label} size={36} />
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-semibold tracking-tight">{label}</h2>
            <p className="text-xs text-muted">
              {session.pageviews} {session.pageviews === 1 ? "page view" : "page views"}
              {session.events > 0 && ` · ${session.events} ${session.events === 1 ? "event" : "events"}`} · {formatSpan(session.durationSeconds)}
            </p>
          </div>
        </div>
      }
    >
      <dl className="card grid grid-cols-2 gap-x-4 gap-y-3 p-4">
        <Fact label="Source">{session.source || "Direct"}</Fact>
        <Fact label="Landed on">{session.entryPath || "–"}</Fact>
        <Fact label="UTM source">{session.utmSource || "–"}</Fact>
        <Fact label="Medium">{session.utmMedium || "–"}</Fact>
        <Fact label="Campaign">{session.utmCampaign || "–"}</Fact>
        <Fact label="Left from">{session.exitPath || "–"}</Fact>
        <Fact label="Device">{[dimensionLabel("device", session.device), session.browser, session.os].filter(Boolean).join(" · ") || "–"}</Fact>
        <Fact label="Country">{session.country ? `${flag} ${countryName(session.country)}` : "–"}</Fact>
      </dl>
      {visit ? <Visit visit={visit} longest={longest} timeZone={timeZone} /> : <p className="text-sm text-muted">The steps of this session could not be found.</p>}
      <Link href={journeyHref} className="inline-flex text-sm font-medium text-accent hover:underline">
        See this visitor&apos;s whole journey →
      </Link>
    </Drawer>
  );
}
