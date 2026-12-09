import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorPanel } from "@/components/card";
import { FlagIcon } from "@/components/icons";
import { JourneyView } from "@/components/journey-view";
import { VisitorAvatar } from "@/components/visitor-avatar";
import { formatDateTime } from "@/lib/format";
import { getGoalStore } from "@/lib/goals";
import { visitorWho } from "@/lib/journeys/who";
import { peopleOfVisitors } from "@/lib/realtime";
import { loadJourney, LOOKBACK_DAYS } from "@/lib/journeys/load";
import { spanRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import { firstValues, hrefWith } from "@/lib/dashboard/href";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visitor · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** `?until=` as a date, or null when missing or invalid. */
function parseUntil(value: string | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default async function VisitorPage({ params, searchParams }: { params: Promise<{ siteId: string; visitorId: string }>; searchParams: Search }) {
  const { siteId, visitorId: rawId } = await params;
  const visitorId = decodeURIComponent(rawId);
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const until = parseUntil(query.until);

  let journey = null;
  let error: string | null = null;
  try {
    const store = getStatsSource();
    // `?payment=<time>` opens the journey that ended in the purchase made at that time.
    const paidAt = parseUntil(query.payment);
    const payment = paidAt
      ? (await store.purchases(site.id, spanRange(paidAt, new Date(paidAt.getTime() + 1), site.timezone), 50, 0)).find((p) => p.visitorId === visitorId)
      : undefined;
    journey = await loadJourney(store, await getGoalStore().list(site.id), site.id, visitorId, until ?? new Date(), payment);
  } catch (e) {
    console.error("journey query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load this visitor. Check the server logs.";
  }
  if (!error && !journey) notFound();
  const who = visitorWho(visitorId, (await peopleOfVisitors(site.id, [visitorId]))[visitorId]);

  return (
    <>
      <Link href={hrefWith(`/dashboard/${site.id}/${query.payment ? "revenue" : "visitors"}`, { range: query.range, from: query.from, to: query.to }, {})} className="mb-5 inline-flex items-center gap-1 rounded-lg text-sm text-muted transition-colors hover:text-ink">
        {query.payment ? "← Revenue" : "← All visitors"}
      </Link>
      {error || !journey ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <>
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <VisitorAvatar label={who.avatarSeed} size={52} />
              <div>
                <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight">{who.name}</h1>
                {who.person && (
                  <p className="mt-0.5 text-sm text-muted">
                    Signed in on this device ·{" "}
                    <Link href={`/dashboard/${site.id}/people/${encodeURIComponent(who.person.id)}`} className="font-medium text-ink underline-offset-2 hover:underline">
                      See them on People
                    </Link>
                  </p>
                )}
                <p className="mt-0.5 text-sm text-muted">
                  {journey.conversion ? `Converted ${formatDateTime(journey.conversion.ts, site.timezone)}` : `Last seen ${formatDateTime(journey.visits.at(-1)!.steps.at(-1)!.ts, site.timezone)}`}
                </p>
              </div>
            </div>
            {journey.conversion && (
              <span className="inline-flex items-center gap-2 rounded-full bg-accent/10 px-3.5 py-1.5 text-sm font-medium text-accent ring-1 ring-accent/25">
                <FlagIcon />
                {journey.conversion.goal ?? "Converted"}
              </span>
            )}
          </header>
          <JourneyView journey={journey} lookbackDays={LOOKBACK_DAYS} timeZone={site.timezone} />
        </>
      )}
    </>
  );
}
