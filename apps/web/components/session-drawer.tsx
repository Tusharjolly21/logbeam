import Link from "next/link";
import type { ReactNode } from "react";
import { countryFlag, countryName, dimensionLabel } from "@/lib/dashboard/labels";
import { formatSpan } from "@/lib/format";
import { visitorLabel } from "@/lib/journeys/label";
import type { JourneyVisit } from "@/lib/journeys/types";
import type { SessionRow } from "@/lib/stats/types";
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

/**
 * One session in a panel over the right side of the page: where it came from, on what, and its
 * steps in order. Server-rendered from the URL (`?session=`), so it opens and closes with links,
 * works without JavaScript and can be shared.
 */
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
    <>
      <Link href={closeHref} scroll={false} aria-label="Close session" className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]" />
      <aside aria-label="Session" className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col overflow-y-auto border-l border-line bg-surface-0 shadow-2xl">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface-0/95 px-5 py-4 backdrop-blur">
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
          <Link href={closeHref} scroll={false} className="btn btn-sm">
            Close
          </Link>
        </header>
        <div className="space-y-4 p-5">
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
        </div>
      </aside>
    </>
  );
}
