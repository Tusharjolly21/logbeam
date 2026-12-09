"use client";

import { pageLabel } from "@/lib/journeys/page-label";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { formatCount } from "@/lib/format";
import { EmptyState } from "../card";
import { FileIcon, InboxIcon, PulseIcon } from "../icons";
import {
  describeEvent,
  timeAgo,
  visitorDetails,
  visitorHue,
} from "@/lib/realtime/format";
import { FEED_KINDS, filterFeed, isFeedKind, type FeedKind } from "@/lib/realtime/filter";
import { newIds, nextPollDelay } from "@/lib/realtime/poll";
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

type Status = "live" | "paused" | "held" | "error";

/** Polls the realtime endpoint while the tab is visible, backing off on errors. */
function useRealtime(siteId: string, initial: RealtimeSnapshot | null, held: boolean) {
  const [snap, setSnap] = useState(initial);
  const [status, setStatus] = useState<Status>(initial ? "live" : "error");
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
        setStatus("error");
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

    document.addEventListener("visibilitychange", onVisibility);
    if (initial || snapRef.current) schedule();
    else void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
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
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function LiveView({
  siteId,
  domain,
  initial,
}: {
  siteId: string;
  domain: string;
  initial: RealtimeSnapshot | null;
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
          </div>
          {snap && <MinuteBars minutes={snap.minutes} now={now} />}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[2fr_3fr] [&>*]:min-w-0">
        <div className="space-y-5">
          <LiveGlobe countries={snap?.countries ?? []} feed={snap?.feed ?? []} fresh={fresh} />
          <ActivePages pages={snap?.pages ?? []} total={snap?.visitors ?? 0} />
        </div>
        <Feed feed={snap?.feed ?? []} fresh={fresh} now={now} />
      </div>
    </div>
  );
}

function StatusLabel({ status }: { status: Status }) {
  const label = {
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

const minuteFmt = new Intl.DateTimeFormat("en", {
  hour: "numeric",
  minute: "2-digit",
});

/**
 * Visitors per minute over the last 30 minutes. Hover, tap or arrow through the bars to read one
 * minute: when it was, and its visitors and page views.
 */
function MinuteBars({ minutes, now }: { minutes: MinuteBucket[]; now: Date }) {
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
                {minutesAgo(picked.t, now)} <span className="text-muted">· {minuteFmt.format(new Date(picked.t))}</span>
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
}: {
  pages: { path: string; visitors: number }[];
  total: number;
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
                className="flex items-center gap-3"
              >
                <div className="relative h-8 min-w-0 flex-1">
                  <motion.div
                    className="absolute inset-y-0 left-0 rounded-lg"
                    initial={false}
                    animate={{
                      width: `${Math.max(2, (p.visitors / max) * 100)}%`,
                    }}
                    transition={SPRING}
                    style={{
                      background:
                        "var(--bar-fill)",
                    }}
                  />
                  <span
                    className="relative block truncate px-2.5 leading-8"
                    title={p.path}
                  >
                    {pageLabel(p.path || "/")}
                  </span>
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
  feed: all,
  fresh,
  now,
}: {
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
            placeholder="Search events"
            aria-label="Search live events"
            className="field h-8 w-44 py-0 text-sm"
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
          aria-label="Recent page views and events"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {feed.map((e) => {
              const { verb, target } = describeEvent(e);
              const details = visitorDetails(e);
              return (
                <motion.li
                  key={e.id}
                  layout
                  transition={SPRING}
                  initial={{ opacity: 0, y: -14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`flex items-start gap-3 rounded-lg px-1 py-2.5 ${fresh.has(e.id) ? "anim-flash" : ""}`}
                >
                  <span
                    className="mt-1.5 size-2 shrink-0 rounded-full"
                    style={{
                      background: `hsl(${visitorHue(e.visitor)} 65% 55%)`,
                    }}
                    title={e.visitor}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate">
                      <span className="text-muted">{verb} </span>
                      {e.type === "event" && target ? (
                        <span className="rounded bg-[var(--surface-0)] px-1.5 py-px font-mono text-xs text-ink">
                          {target}
                        </span>
                      ) : (
                        <span className="font-medium">{target}</span>
                      )}
                      {e.type === "event" && e.path && (
                        <span className="text-muted"> on {pageLabel(e.path)}</span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {e.visitor}
                      {details && ` · ${details}`}
                      {e.referrer && ` · from ${e.referrer}`}
                    </p>
                  </div>
                  <time
                    dateTime={e.ts}
                    className="tabular shrink-0 text-xs text-muted"
                    title={new Date(e.ts).toLocaleString()}
                  >
                    {timeAgo(e.ts, now)}
                  </time>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      )}
    </section>
  );
}
