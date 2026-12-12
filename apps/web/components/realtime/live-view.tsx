"use client";

import { pageLabel } from "@/lib/journeys/page-label";
import { pageUrl } from "@/lib/dashboard/page-url";
import { barPercent } from "@/lib/ui/bar";
import { PageOpenLink } from "../page-open-link";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { formatCount, formatDateTime, formatTime } from "@/lib/format";
import { clockLabel } from "@/lib/viewer-clock";
import { useViewerClock } from "../viewer-clock";
import { EmptyState } from "../card";
import { FileIcon, InboxIcon, PulseIcon } from "../icons";
import Link from "next/link";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { describeEvent, groupFeed, groupReferrer, timeAgo, visitLabel } from "@/lib/realtime/format";
import { VisitorAvatar } from "../visitor-avatar";
import { visitorWho } from "@/lib/journeys/who";
import { FEED_KINDS, filterFeed, isFeedKind, type FeedKind } from "@/lib/realtime/filter";
import { isReconnecting, isStale, newIds, nextPollDelay } from "@/lib/realtime/poll";
import type {
  LiveEvent,
  MinuteBucket,
  RealtimeSnapshot,
} from "@/lib/realtime/types";
import { SectionTitle } from "../section-title";
import { ChartTip, TipRow, useScrub } from "../chart-tip";
import { minutesAgo } from "@/lib/ui/scrub";
import { LiveGlobe } from "./live-globe";
import { Select } from "../select";

const SPRING = { type: "spring", stiffness: 420, damping: 36 } as const;

type Status = "connecting" | "live" | "paused" | "held" | "error";

/** Polls the realtime endpoint while the tab is visible, backing off on errors. */
function useRealtime(siteId: string, initial: RealtimeSnapshot | null, held: boolean) {
  const [snap, setSnap] = useState(initial);
  const [status, setStatus] = useState<Status>(initial ? "live" : "connecting");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const feedRef = useRef<LiveEvent[]>(initial?.feed ?? []);
  const snapRef = useRef(initial);

  useEffect(() => {
    if (held) {
      setStatus("held");
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let controller: AbortController | undefined;
    let stopped = false;

    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === "visible")
        timer = setTimeout(tick, nextPollDelay(failures));
    };

    async function tick() {
      controller?.abort();
      controller = new AbortController();
      try {
        const res = await fetch(
          `/api/sites/${encodeURIComponent(siteId)}/realtime`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (res.status === 401) {
          window.location.assign("/login");
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const next = (await res.json()) as RealtimeSnapshot;
        setFresh(newIds(feedRef.current, next.feed));
        feedRef.current = next.feed;
        snapRef.current = next;
        setSnap(next);
        setStatus("live");
        failures = 0;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        failures += 1;
        // One dropped poll keeps the last data and the Live label; the next try comes 5s later.
        if (isReconnecting(failures)) setStatus("error");
      }
      schedule();
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setStatus((s) => (s === "paused" ? "live" : s));
        void tick();
      } else {
        clearTimeout(timer);
        controller?.abort();
        setStatus("paused");
      }
    };

    // A page the browser restores from its back/forward cache keeps its old data: refresh at once.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted && document.visibilityState === "visible") void tick();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    // Going back to this page reuses the snapshot it was first rendered with, which can be minutes
    // old: fetch a fresh one now rather than showing old people for a whole poll.
    const shown = snapRef.current;
    if (shown && !isStale(shown.now, Date.now())) schedule();
    else void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [siteId, initial, held]);

  return { snap, status, fresh };
}

/**
 * Re-renders every few seconds so "12s ago" labels keep moving between polls. Starts from the
 * snapshot's own time, so the server and the browser render the same labels on first paint.
 */
function useNow(start: string | undefined, intervalMs = 5_000) {
  const [now, setNow] = useState(() => (start ? new Date(start) : new Date()));
  useEffect(() => {
    // Catch up at once: a snapshot shown again after going back would otherwise read "2m ago"
    // for something that happened ten minutes ago, until the first interval.
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function LiveView({
  siteId,
  domain,
  initial,
  ownVisitsExcluded = false,
}: {
  siteId: string;
  domain: string;
  initial: RealtimeSnapshot | null;
  /** The site's Excluded traffic rules leave out the person viewing this page. */
  ownVisitsExcluded?: boolean;
}) {
  const [held, setHeld] = useState(false);
  const { snap, status, fresh } = useRealtime(siteId, initial, held);
  const now = useNow(initial?.now);

  return (
    <div className="space-y-5">
      <section className="card relative overflow-hidden p-6">
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusLabel status={status} />
              <button type="button" onClick={() => setHeld((h) => !h)} aria-pressed={held} className="btn btn-sm">
                {held ? "Resume updates" : "Pause updates"}
              </button>
            </div>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-3">
              <span
                className="tabular text-[2.75rem] font-medium leading-none tracking-[-0.03em]"
                aria-live="polite"
              >
                {snap ? formatCount(snap.visitors) : "–"}
              </span>
              <span className="text-sm text-muted">
                {snap?.visitors === 1 ? "visitor" : "visitors"} on {domain}{" "}
                right now
              </span>
            </p>
            <p className="mt-2 text-xs text-muted">
              Active in the last {snap?.windowMinutes ?? 5} minutes ·{" "}
              {snap ? formatCount(snap.pageviews) : "–"} pageviews
            </p>
            <CountingNote siteId={siteId} ownVisitsExcluded={ownVisitsExcluded} />
          </div>
          {snap && <MinuteBars minutes={snap.minutes} now={now} />}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[2fr_3fr] [&>*]:min-w-0">
        <div className="space-y-5">
          <LiveGlobe countries={snap?.countries ?? []} feed={snap?.feed ?? []} fresh={fresh} />
          <ActivePages pages={snap?.pages ?? []} total={snap?.visitors ?? 0} domain={domain} />
        </div>
        <Feed siteId={siteId} domain={domain} feed={snap?.feed ?? []} fresh={fresh} now={now} />
      </div>
    </div>
  );
}

/**
 * What Realtime leaves out, so a lower number than another analytics tool's live count does not read as missing data:
 * bots and data-center networks always, and the viewer's own visits when an Excluded traffic rule covers them.
 */
function CountingNote({ siteId, ownVisitsExcluded }: { siteId: string; ownVisitsExcluded: boolean }) {
  return (
    <p className="mt-1 max-w-md text-xs text-muted">
      {ownVisitsExcluded ? (
        <>
          Your own visits are left out (
          <Link href={`/dashboard/${siteId}/settings/exclusions`} className="underline decoration-line underline-offset-2 hover:text-ink">
            Excluded traffic
          </Link>
          ), and so are bots and data-center networks, so other tools can show more people.
        </>
      ) : (
        "Bots and data-center networks are left out, so other tools can show more people."
      )}
    </p>
  );
}

function StatusLabel({ status }: { status: Status }) {
  const label = {
    connecting: "Connecting…",
    live: "Live",
    paused: "Paused while this tab is hidden",
    held: "Updates paused",
    error: "Reconnecting…",
  }[status];
  return (
    <span
      className={`chip ${status === "live" ? "!border-good/30 !bg-good/10 !text-good" : ""}`}
    >
      <span className="relative flex size-2">
        {status === "live" && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-60 motion-reduce:hidden" />
        )}
        <span
          className={`relative inline-flex size-2 rounded-full ${status === "live" ? "bg-good" : status === "error" ? "bg-critical" : "bg-muted"}`}
        />
      </span>
      {label}
    </span>
  );
}

/**
 * Visitors per minute over the last 30 minutes. Hover, tap or arrow through the bars to read one
 * minute: when it was, and its visitors and page views.
 */
function MinuteBars({ minutes, now }: { minutes: MinuteBucket[]; now: Date }) {
  const clock = useViewerClock();
  const max = Math.max(1, ...minutes.map((m) => m.visitors));
  const { index, bind, left } = useScrub(minutes.length);
  const picked = index === null ? null : minutes[index]!;
  return (
    <figure className="w-full sm:w-96">
      <div className="relative">
        <div
          {...bind}
          className="scrub-area flex h-20 items-end gap-[3px]"
          role="group"
          aria-label="Visitors per minute, last 30 minutes. Use the arrow keys to read each minute."
        >
          {minutes.map((m, i) => (
            <motion.div
              key={m.t}
              className={`flex-1 rounded-full transition-opacity duration-150 ${m.visitors ? "bg-accent" : "bg-line"} ${index !== null && index !== i ? "opacity-35" : ""}`}
              initial={false}
              animate={{
                height: `${Math.max(m.visitors ? 8 : 4, (m.visitors / max) * 100)}%`,
              }}
              transition={SPRING}
            />
          ))}
        </div>
        <ChartTip anchor={bind.ref} at={index === null ? null : left(index)}>
          {picked && (
            <>
              <div className="font-medium text-ink">
                {minutesAgo(picked.t, now)}{" "}
                <span className="text-muted">
                  · {formatTime(picked.t, clock?.zone)} {clockLabel({ zone: clock?.zone ?? "UTC" }, new Date(picked.t))}
                </span>
              </div>
              <TipRow label="Visitors" value={formatCount(picked.visitors)} dot="var(--accent)" strong />
              <TipRow label="Page views" value={formatCount(picked.pageviews)} />
            </>
          )}
        </ChartTip>
      </div>
      <figcaption className="mt-2 flex justify-between text-[11px] text-muted">
        <span>30 min ago</span>
        <span>now</span>
      </figcaption>
    </figure>
  );
}

function ActivePages({
  pages,
  total,
  domain,
}: {
  pages: { path: string; visitors: number }[];
  total: number;
  /** The site's domain, for the icon that opens each page. */
  domain: string;
}) {
  const max = Math.max(1, ...pages.map((p) => p.visitors));
  return (
    <section className="card p-5">
      <SectionTitle icon={<FileIcon />} tone="blue">
        Active pages
      </SectionTitle>
      {pages.length === 0 ? (
        <EmptyState
          icon={<InboxIcon />}
          title={
            total === 0
              ? "Nobody is on the site right now"
              : "No page views in the last few minutes"
          }
        >
          Pages with visitors show up here as they are opened.
        </EmptyState>
      ) : (
        <ul className="mt-4 space-y-1 text-sm">
          <AnimatePresence initial={false} mode="popLayout">
            {pages.map((p) => (
              <motion.li
                key={p.path}
                layout
                transition={SPRING}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="group flex items-center gap-3"
              >
                <div className="relative flex h-8 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-lg px-2.5" style={{ background: "var(--bar-track)" }}>
                  <motion.div
                    aria-hidden
                    className="absolute inset-y-0 left-0"
                    initial={false}
                    animate={{ width: `${barPercent(p.visitors, max)}%` }}
                    transition={SPRING}
                    style={{ background: "var(--bar-fill)" }}
                  />
                  <span className="relative block min-w-0 truncate" title={p.path}>
                    {pageLabel(p.path || "/")}
                  </span>
                  <PageOpenLink url={pageUrl(domain, p.path || "/")} label={pageLabel(p.path || "/")} className="relative" />
                </div>
                <span className="tabular w-10 text-right font-medium">
                  {formatCount(p.visitors)}
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

function Feed({
  siteId,
  domain,
  feed: all,
  fresh,
  now,
}: {
  siteId: string;
  /** The site's domain, for the icon that opens a viewed page. */
  domain: string;
  feed: LiveEvent[];
  fresh: Set<string>;
  now: Date;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<FeedKind>("all");
  const feed = filterFeed(all, { kind, query });
  const filtering = query.trim() !== "" || kind !== "all";
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle icon={<PulseIcon />} tone="green">
          Live feed
        </SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people or pages"
            aria-label="Search live events"
            className="field h-8 w-48 py-0 text-sm"
          />
          <Select value={kind} onChange={(v) => isFeedKind(v) && setKind(v)} aria-label="Event type" size="sm" options={FEED_KINDS} className="w-40" />
        </div>
      </div>
      {feed.length === 0 && filtering && all.length > 0 ? (
        <EmptyState icon={<InboxIcon />} title="No matching events">
          Nothing in the last 30 minutes matches. Clear the search or pick another type.
        </EmptyState>
      ) : feed.length === 0 ? (
        <EmptyState icon={<InboxIcon />} title="Waiting for activity">
          Page views and events show up here as they happen.
        </EmptyState>
      ) : (
        <ol
          className="mt-3 max-h-[32rem] divide-y divide-line overflow-y-auto text-sm"
          aria-label="Recent visitors and what they did"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {groupFeed(feed).map((g) => (
              <motion.li
                key={g.key}
                layout
                transition={SPRING}
                initial={{ opacity: 0, y: -14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`rounded-lg px-1 py-3 ${g.events.some((e) => fresh.has(e.id)) ? "anim-flash" : ""}`}
              >
                <FeedRow siteId={siteId} domain={domain} events={g.events} now={now} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
    </section>
  );
}

/** How many earlier steps a feed row lists before it sums the rest up. */
const EARLIER_SHOWN = 3;

/**
 * One visitor's recent run of activity: who they are (their name when signed in, otherwise their
 * friendly visitor name and face), where they are and came from, how often they have been, and
 * what they just did, with the steps before it. The name opens their full timeline.
 */
function FeedRow({ siteId, domain, events, now }: { siteId: string; domain: string; events: LiveEvent[]; now: Date }) {
  const clock = useViewerClock();
  const latest = events[0]!;
  const { verb, target } = describeEvent(latest);
  const person = events.find((e) => e.person)?.person;
  const visits = events.find((e) => e.visits)?.visits;
  const who = visitorWho(latest.visitorId, person);
  const href = person
    ? `/dashboard/${encodeURIComponent(siteId)}/people/${encodeURIComponent(person.id)}?back=realtime`
    : `/dashboard/${encodeURIComponent(siteId)}/visitors/${encodeURIComponent(latest.visitorId)}?back=realtime`;
  const referrer = groupReferrer(events);
  const device = latest.device ? latest.device.charAt(0).toUpperCase() + latest.device.slice(1) : "";
  const meta = [latest.browser, device, referrer && `via ${referrer}`, visitLabel(visits)].filter(Boolean);
  const earlier = events.slice(1).reverse();
  const hidden = Math.max(0, earlier.length - EARLIER_SHOWN);
  return (
    <div className="flex items-start gap-3">
      <Link href={href} className="shrink-0" tabIndex={-1} aria-hidden>
        <VisitorAvatar label={who.avatarSeed} size={36} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate">
            <Link href={href} className="font-medium text-ink underline-offset-2 hover:underline">
              {who.name}
            </Link>
            {person && <span className="chip ml-2 align-[1px] !py-0 text-[0.7rem]">Signed in</span>}
          </p>
          <time dateTime={latest.ts} className="tabular shrink-0 text-xs text-muted" title={`${formatDateTime(latest.ts, clock?.zone)} ${clockLabel({ zone: clock?.zone ?? "UTC" }, new Date(latest.ts))}`}>
            {timeAgo(latest.ts, now)}
          </time>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">
          {latest.country && (
            <>
              <span aria-hidden>{countryFlag(latest.country)} </span>
              {countryName(latest.country)}
              {meta.length > 0 && " · "}
            </>
          )}
          {meta.join(" · ")}
        </p>
        <p className="group mt-1.5 flex min-w-0 items-center gap-1">
          <span className="min-w-0 truncate">
            <span className="text-muted">{verb} </span>
            {latest.type === "event" && target ? (
              <span className="rounded bg-[var(--surface-0)] px-1.5 py-px font-mono text-xs text-ink">{target}</span>
            ) : (
              <span className="font-medium" title={latest.path}>{target}</span>
            )}
            {latest.type === "event" && latest.path && <span className="text-muted"> on {pageLabel(latest.path)}</span>}
          </span>
          {(latest.type === "pageview" || latest.path) && <PageOpenLink url={pageUrl(domain, latest.path || "/")} label={pageLabel(latest.path || "/")} />}
        </p>
        {earlier.length > 0 && (
          <p className="mt-1 truncate text-xs text-muted">
            Before that: {hidden > 0 && `${hidden} more, `}
            {earlier.slice(-EARLIER_SHOWN).map((e, i) => (
              <span key={e.id}>
                {i > 0 && <span aria-hidden> → </span>}
                {e.type === "pageview" ? pageLabel(e.path || "/") : describeEvent(e).target || describeEvent(e).verb.toLowerCase()}
              </span>
            ))}
          </p>
        )}
      </div>
    </div>
  );
}
