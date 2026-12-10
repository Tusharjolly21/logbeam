import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { backTarget } from "@/lib/dashboard/back";
import { firstValues } from "@/lib/dashboard/href";
import { notFound } from "next/navigation";
import { ErrorPanel } from "@/components/card";
import { DownloadIcon, FileIcon, LayersIcon, LockIcon, MonitorIcon, PulseIcon, TagIcon } from "@/components/icons";
import { IconTile } from "@/components/icon-tile";
import { PageOpenLink } from "@/components/page-open-link";
import { Kpi, KpiStrip } from "@/components/kpi";
import { Reveal } from "@/components/landing/reveal";
import { SectionTitle } from "@/components/section-title";
import { TechMarks } from "@/components/tech-marks";
import { VisitorAvatar } from "@/components/visitor-avatar";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { pageUrl } from "@/lib/dashboard/page-url";
import { formatCount, formatDateTime, formatTime } from "@/lib/format";
import { visitorLabel } from "@/lib/journeys/label";
import { personStore, type Person, type PersonEvent } from "@/lib/persons";
import { groupByDay, personTitle, traitEntries } from "@/lib/persons/view";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { ZoneTag } from "@/components/viewer-clock";

export const dynamic = "force-dynamic";
export const metadata = { title: "Person · LogBeam" };

/** The newest events shown on the page; the API pages through the rest. */
const SHOWN_EVENTS = 200;

export default async function PersonPage({ params, searchParams }: { params: Promise<{ siteId: string; personId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { siteId, personId: rawId } = await params;
  const personId = decodeURIComponent(rawId);
  const { site, role } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const canHandlePrivacy = role === "owner" || role === "admin";

  let person: Person | null = null;
  let events: PersonEvent[] = [];
  let error: string | null = null;
  try {
    const store = personStore();
    [person, events] = await Promise.all([store.get(site.id, personId), store.events(site.id, personId, SHOWN_EVENTS, 0)]);
  } catch (e) {
    console.error("person query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load this person. Check the server logs.";
  }
  if (!error && !person) notFound();
  const target = backTarget(site.id, firstValues(await searchParams), "people");

  const back = (
    <BackLink href={target.href} className="mb-5">
      {target.label}
    </BackLink>
  );
  if (error || !person) {
    return (
      <>
        {back}
        <ErrorPanel>{error}</ErrorPanel>
      </>
    );
  }

  const { title, subtitle } = personTitle(person.personId, person.properties);
  const traits = traitEntries(person.properties);
  // What each device looks like, from its newest event on the page.
  const look = new Map<string, PersonEvent>();
  for (const e of events) if (!look.has(e.visitorId)) look.set(e.visitorId, e);
  const days = groupByDay(events, clock.zone);
  const exportHref = `/api/sites/${encodeURIComponent(site.id)}/privacy/export?kind=user&id=${encodeURIComponent(person.personId)}`;

  return (
    <>
      {back}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <VisitorAvatar label={person.personId} size={56} />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[1.75rem] font-semibold leading-tight tracking-tight">{title}</h1>
            {subtitle && <p className="mt-0.5 truncate text-sm text-muted">{subtitle}</p>}
          </div>
        </div>
        {canHandlePrivacy && (
          <div className="flex flex-wrap gap-2">
            <a href={exportHref} download className="btn btn-sm">
              <DownloadIcon width={14} height={14} />
              Download data
            </a>
            <Link href={`/dashboard/${site.id}/settings/privacy?kind=user&id=${encodeURIComponent(person.personId)}`} className="btn btn-sm">
              <LockIcon width={14} height={14} />
              Privacy request
            </Link>
          </div>
        )}
      </header>

      <KpiStrip standalone columns={4} className="mb-6">
        <Kpi label="Page views" icon={<FileIcon />} value={formatCount(person.activity.pageviews)} change={null} />
        <Kpi label="Events" icon={<PulseIcon />} value={formatCount(person.activity.events)} change={null} />
        <Kpi label="Devices" icon={<MonitorIcon />} value={formatCount(person.deviceCount)} change={null} />
        <Kpi label="First seen" icon={<LayersIcon />} value={<span className="text-lg">{formatDateTime(person.activity.firstEvent ?? person.firstSeen, clock.zone)}<ZoneTag at={person.activity.firstEvent ?? person.firstSeen} className="text-sm font-normal" /></span>} change={null} />
      </KpiStrip>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="card min-w-0 p-5">
          <SectionTitle icon={<PulseIcon />} tone="purple">
            Activity
          </SectionTitle>
          <p className="mt-1 text-sm text-muted">
            Every page view and event from all of their devices, signed in or not, newest first, times in
            <ZoneTag dot={false} className="ml-1" />.
            {events.length === SHOWN_EVENTS ? ` Showing the newest ${SHOWN_EVENTS}.` : ""}
          </p>
          {days.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No page views or events are stored for this person.</p>
          ) : (
            <ol className="mt-4 space-y-5">
              {days.map((d, i) => (
                <li key={d.day}>
                  <Reveal delay={Math.min(i, 4) * 0.04}>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{d.day}</p>
                    <ul className="relative space-y-1 border-l border-line pl-4">
                      {d.events.map((e) => (
                        <li key={e.id} className="group relative flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-surface-2/70">
                          <span aria-hidden className={`absolute -left-[1.32rem] top-1/2 size-2 -translate-y-1/2 rounded-full ring-2 ring-surface-1 ${e.type === "event" ? "bg-accent" : "bg-line-strong"}`} />
                          <IconTile size="sm" tone={e.type === "event" ? "purple" : undefined}>
                            {e.type === "event" ? <TagIcon /> : <FileIcon />}
                          </IconTile>
                          <div className="min-w-0 flex-1">
                            <p className="flex min-w-0 items-center gap-1 text-sm">
                              <span className="truncate">
                                {e.type === "event" ? <span className="font-medium">{e.name}</span> : <span className="font-mono text-[0.82rem]">{e.path || "/"}</span>}
                                {e.type === "event" && e.path && <span className="text-muted"> on {e.path}</span>}
                              </span>
                              {(e.type !== "event" || e.path) && <PageOpenLink url={pageUrl(site.domain, e.path || "/")} label={e.path || "/"} />}
                            </p>
                            <p className="truncate text-xs text-muted">{visitorLabel(e.visitorId)}</p>
                          </div>
                          <span className="hidden shrink-0 sm:inline-flex">
                            <TechMarks browser={e.browser} os={e.os} device={e.device} />
                          </span>
                          <time className="tabular w-16 shrink-0 text-right text-xs text-muted" dateTime={e.ts}>
                            {formatTime(e.ts, clock.zone)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  </Reveal>
                </li>
              ))}
            </ol>
          )}
        </section>

        <aside className="space-y-5">
          <section className="card p-5">
            <SectionTitle icon={<TagIcon />} tone="teal">
              Traits
            </SectionTitle>
            {traits.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                None yet. Send them with <code className="text-ink">logbeam(&quot;identify&quot;, id, &#123; plan: &quot;pro&quot; &#125;)</code>.
              </p>
            ) : (
              <dl className="mt-3 divide-y divide-line text-sm">
                {traits.map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-3 py-2">
                    <dt className="shrink-0 text-muted">{k}</dt>
                    <dd className="min-w-0 truncate text-right font-medium" title={v}>
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className="card p-5">
            <SectionTitle icon={<MonitorIcon />} tone="blue">
              Devices
            </SectionTitle>
            <ul className="mt-3 space-y-2">
              {person.devices.map((d) => {
                const e = look.get(d.visitorId);
                const server = d.visitorId.startsWith("user:");
                const body = (
                  <>
                    <VisitorAvatar label={visitorLabel(d.visitorId)} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{server ? "Server events" : visitorLabel(d.visitorId)}</p>
                      <p className="truncate text-xs text-muted" title={e?.country ? countryName(e.country) : undefined}>
                        {e?.country ? `${countryFlag(e.country)} ` : ""}
                        {formatDateTime(d.lastSeen, clock.zone)}
                      </p>
                    </div>
                    {e && !server && <TechMarks browser={e.browser} os={e.os} device={e.device} />}
                  </>
                );
                const row = "flex items-center gap-3 rounded-xl p-2 ring-1 ring-line transition-colors";
                return (
                  <li key={d.visitorId}>
                    {server ? (
                      <div className={row}>{body}</div>
                    ) : (
                      <Link href={`/dashboard/${site.id}/visitors/${encodeURIComponent(d.visitorId)}`} className={`${row} hover:bg-surface-2/70`}>
                        {body}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
