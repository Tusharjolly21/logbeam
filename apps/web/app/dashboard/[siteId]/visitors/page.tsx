import Link from "next/link";
import { Card, ErrorPanel } from "@/components/card";
import { PeopleIcon, RouteIcon, TargetIcon } from "@/components/icons";
import { ParamPicker } from "@/components/param-picker";
import { RangeMenu } from "@/components/range-menu";
import { ActiveFilters } from "@/components/active-filters";
import { PageHeader } from "@/components/shell/page-header";
import { SessionDrawer } from "@/components/session-drawer";
import { SessionsTable } from "@/components/sessions-table";
import { VisitorsTable } from "@/components/visitors-table";
import { peopleOfVisitors } from "@/lib/realtime";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { getGoalStore, type Goal } from "@/lib/goals";
import { PAGE_SIZE, parseLimit } from "@/lib/dashboard/limit";
import { buildJourney } from "@/lib/journeys/build";
import type { JourneyVisit, VisitorRow } from "@/lib/journeys/types";
import { longestStay } from "@/lib/journeys/view";
import { endOfLocalDay, resolveRange, spanRange } from "@/lib/range";
import { parseSessionKey, sessionKey } from "@/lib/sessions/key";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { getStatsSource, type AnalyticsStore } from "@/lib/stats";
import type { SessionRow } from "@/lib/stats/types";
import { DEFAULT_VISITOR_SORT, parseVisitorSort, VISITOR_SORT_HINTS, VISITOR_SORT_LABELS, VISITOR_SORTS } from "@/lib/stats/visitor-sort";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visitors · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Bounds the timeline read for one very busy session. */
const MAX_SESSION_EVENTS = 500;

interface OpenSession {
  session: SessionRow;
  visit: JourneyVisit | null;
  longest: number;
}

/**
 * The session a `?session=` key names, with its steps. Sessions never cross midnight in the site's
 * time zone, so reading from its start to the end of that day returns the whole session and nothing before it.
 */
async function loadSession(store: AnalyticsStore, siteId: string, timeZone: string, value: string | undefined): Promise<OpenSession | null> {
  const key = parseSessionKey(value);
  if (!key) return null;
  const found = await store.sessions(siteId, spanRange(key.start, endOfLocalDay(key.start, timeZone), timeZone), 50, 0, key.visitorId);
  const session = found.find((s) => s.start === key.start.toISOString());
  if (!session) return null;
  const events = await store.visitorEvents(siteId, key.visitorId, key.start, new Date(Date.parse(session.end) + 1), MAX_SESSION_EVENTS);
  const journey = buildJourney(events);
  return { session, visit: journey?.visits[0] ?? null, longest: journey ? longestStay(journey) : 0 };
}

export default async function VisitorsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const query = firstValues(await searchParams);
  const range = resolveRange(query, new Date(), site.timezone);
  const limit = parseLimit(query.limit);
  const view = query.view === "sessions" ? "sessions" : "visitors";
  const sort = parseVisitorSort(query.sort);
  const basePath = `/dashboard/${site.id}/visitors`;
  const keepRange = { range: query.range, from: query.from, to: query.to };
  const keep = hrefWith("", keepRange, {});

  let goals: Goal[] = [];
  let goal: Goal | undefined;
  let visitors: VisitorRow[] | null = null;
  let sessions: SessionRow[] | null = null;
  let open: OpenSession | null = null;
  let error: string | null = null;
  try {
    const store = getStatsSource();
    // One extra row tells us whether there is more to load.
    if (view === "sessions") [sessions, open] = await Promise.all([store.sessions(site.id, range, limit + 1, 0), loadSession(store, site.id, site.timezone, query.session)]);
    else {
      goals = await getGoalStore().list(site.id);
      goal = goals.find((g) => g.id === query.goal);
      visitors = await store.visitors(site.id, range, limit + 1, 0, { goal, sort });
    }
  } catch (e) {
    console.error("visitors query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : `Could not load ${view}. Check the server logs.`;
  }
  const rows = visitors ?? sessions;
  // Signed-in people show under their own name. Only the rows on screen are looked up.
  const people = rows ? await peopleOfVisitors(site.id, [...rows.slice(0, limit).map((r) => r.visitorId), ...(open ? [open.session.visitorId] : [])]) : {};
  const more = rows !== null && rows.length > limit;
  const tabs = [
    { label: "Visitors", href: hrefWith(basePath, query, { view: null, limit: null, session: null }), active: view === "visitors" },
    { label: "Sessions", href: hrefWith(basePath, query, { view: "sessions", limit: null, goal: null, sort: null }), active: view === "sessions" },
  ];
  const hint =
    view === "sessions"
      ? `Newest first. A session is one sitting: everything a visitor did until they left for more than 30 minutes. Open one to see each step.`
      : `${goal ? `Visitors who completed ${goal.name} in this period, with all of their activity. ` : ""}${VISITOR_SORT_HINTS[sort]}. ${site.mode === "product" ? "A visitor who comes back on another day is the same visitor." : "To keep visitors anonymous, someone who comes back on another day counts as a new visitor."}`;

  return (
    <>
      <PageHeader title="Visitors" actions={<RangeMenu range={range} basePath={basePath} params={{ ...query, limit: undefined, session: undefined }} />}>
        Everyone who came by, newest first. Open one to see every page they viewed.
      </PageHeader>
      {view === "visitors" && goal && (
        <ActiveFilters
          items={[
            { key: "goal", name: "Completed", op: <></>, value: goal.name, mark: <TargetIcon width={15} height={15} className="text-muted" />, removeHref: hrefWith(basePath, query, { goal: null, limit: null }), removeLabel: `Remove filter: completed ${goal.name}` },
          ]}
          clearHref={hrefWith(basePath, query, { goal: null, limit: null })}
          clearLabel="Show all visitors"
        />
      )}
      {error || !rows ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <Card title={view === "sessions" ? "Sessions" : "Visitors"} icon={view === "sessions" ? <RouteIcon /> : <PeopleIcon />} tone="purple" tabs={tabs} hint={hint}>
          {sessions ? (
            <SessionsTable rows={sessions.slice(0, limit)} href={(r) => hrefWith(basePath, query, { session: sessionKey(r.start, r.visitorId) })} timeZone={clock.zone} people={people} />
          ) : (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {goals.length > 0 && (
                  <ParamPicker
                    action={basePath}
                    param="goal"
                    label="Completed goal"
                    allLabel="All visitors"
                    options={goals.map((g) => ({ value: g.id, label: `Completed: ${g.name}` }))}
                    value={goal?.id ?? ""}
                    keep={{ ...query, limit: undefined }}
                  />
                )}
                <ParamPicker
                  action={basePath}
                  param="sort"
                  label="Sort visitors"
                  allLabel={VISITOR_SORT_LABELS[DEFAULT_VISITOR_SORT]}
                  options={VISITOR_SORTS.filter((s) => s !== DEFAULT_VISITOR_SORT).map((s) => ({ value: s, label: VISITOR_SORT_LABELS[s] }))}
                  value={sort === DEFAULT_VISITOR_SORT ? "" : sort}
                  keep={{ ...query, limit: undefined }}
                />
              </div>
              <VisitorsTable rows={visitors!.slice(0, limit)} basePath={basePath} query={keep} timeZone={clock.zone} goalName={goal?.name} people={people} />
            </>
          )}
          {more && (
            <div className="mt-4 text-center">
              <Link href={hrefWith(basePath, query, { limit: String(limit + PAGE_SIZE), session: null })} scroll={false} className="btn btn-sm">
                Load more {view}
              </Link>
            </div>
          )}
        </Card>
      )}
      {open && (
        <SessionDrawer
          session={open.session}
          visit={open.visit}
          longest={open.longest}
          closeHref={hrefWith(basePath, query, { session: null })}
          journeyHref={hrefWith(`${basePath}/${encodeURIComponent(open.session.visitorId)}`, keepRange, { until: open.session.end })}
          timeZone={clock.zone}
          person={people[open.session.visitorId]}
          siteDomain={site.domain}
        />
      )}
    </>
  );
}
