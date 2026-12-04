"use client";

import { useEffect, useRef, useState } from "react";
import { formatCount } from "@/lib/format";
import { describeEvent, timeAgo, visitorDetails, visitorHue } from "@/lib/realtime/format";
import { newIds, nextPollDelay } from "@/lib/realtime/poll";
import type { LiveEvent, MinuteBucket, RealtimeSnapshot } from "@/lib/realtime/types";

type Status = "live" | "paused" | "error";

/** Polls the realtime endpoint while the tab is visible, backing off on errors. */
function useRealtime(siteId: string, initial: RealtimeSnapshot | null) {
  const [snap, setSnap] = useState(initial);
  const [status, setStatus] = useState<Status>(initial ? "live" : "error");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const feedRef = useRef<LiveEvent[]>(initial?.feed ?? []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let controller: AbortController | undefined;
    let stopped = false;

    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === "visible") timer = setTimeout(tick, nextPollDelay(failures));
    };

    async function tick() {
      controller?.abort();
      controller = new AbortController();
      try {
        const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/realtime`, { signal: controller.signal, cache: "no-store" });
        if (res.status === 401) {
          window.location.assign("/login");
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const next = (await res.json()) as RealtimeSnapshot;
        setFresh(newIds(feedRef.current, next.feed));
        feedRef.current = next.feed;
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
    if (initial) schedule();
    else void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [siteId, initial]);

  return { snap, status, fresh };
}

/** Re-renders every few seconds so "12s ago" labels keep moving between polls. */
function useNow(intervalMs = 5_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function LiveView({ siteId, domain, initial }: { siteId: string; domain: string; initial: RealtimeSnapshot | null }) {
  const { snap, status, fresh } = useRealtime(siteId, initial);
  const now = useNow();

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-line bg-surface-1 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <StatusLabel status={status} />
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
              <span className="tabular text-4xl font-semibold tracking-tight" aria-live="polite">
                {snap ? formatCount(snap.visitors) : "–"}
              </span>
              <span className="text-sm text-muted">
                {snap?.visitors === 1 ? "visitor" : "visitors"} on {domain} right now
              </span>
            </p>
            <p className="mt-1 text-xs text-muted">
              Active in the last {snap?.windowMinutes ?? 5} minutes · {snap ? formatCount(snap.pageviews) : "–"} pageviews
            </p>
          </div>
          {snap && <MinuteBars minutes={snap.minutes} />}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[2fr_3fr] [&>*]:min-w-0">
        <ActivePages pages={snap?.pages ?? []} total={snap?.visitors ?? 0} />
        <Feed feed={snap?.feed ?? []} fresh={fresh} now={now} />
      </div>
    </div>
  );
}

function StatusLabel({ status }: { status: Status }) {
  const label = { live: "Live", paused: "Paused while this tab is hidden", error: "Reconnecting…" }[status];
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-muted">
      <span className="relative flex size-2">
        {status === "live" && <span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-60 motion-reduce:hidden" />}
        <span className={`relative inline-flex size-2 rounded-full ${status === "live" ? "bg-good" : status === "error" ? "bg-critical" : "bg-muted"}`} />
      </span>
      {label}
    </span>
  );
}

const minuteFmt = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" });

/** Visitors per minute over the last 30 minutes. */
function MinuteBars({ minutes }: { minutes: MinuteBucket[] }) {
  const max = Math.max(1, ...minutes.map((m) => m.visitors));
  return (
    <figure className="w-full sm:w-80">
      <div className="flex h-16 items-end gap-px" role="img" aria-label="Visitors per minute, last 30 minutes">
        {minutes.map((m) => (
          <div
            key={m.t}
            className="flex-1 rounded-t-sm bg-accent"
            style={{ height: `${Math.max(m.visitors ? 6 : 2, (m.visitors / max) * 100)}%`, opacity: m.visitors ? 0.8 : 0.2 }}
            title={`${minuteFmt.format(new Date(m.t))}: ${m.visitors} visitors, ${m.pageviews} pageviews`}
          />
        ))}
      </div>
      <figcaption className="mt-1 flex justify-between text-[11px] text-muted">
        <span>30 min ago</span>
        <span>now</span>
      </figcaption>
    </figure>
  );
}

function ActivePages({ pages, total }: { pages: { path: string; visitors: number }[]; total: number }) {
  const max = Math.max(1, ...pages.map((p) => p.visitors));
  return (
    <section className="rounded-xl border border-line bg-surface-1 p-5">
      <h2 className="text-sm font-semibold">Active pages</h2>
      {pages.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">{total === 0 ? "Nobody is on the site right now" : "No page views in the last few minutes"}</p>
      ) : (
        <ul className="mt-3 space-y-0.5 text-sm">
          {pages.map((p) => (
            <li key={p.path} className="flex items-center gap-3">
              <div className="relative h-7 min-w-0 flex-1">
                <div className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${(p.visitors / max) * 100}%`, background: "var(--bar)" }} />
                <span className="relative block truncate px-2 leading-7" title={p.path}>
                  {p.path || "/"}
                </span>
              </div>
              <span className="tabular w-10 text-right font-medium">{formatCount(p.visitors)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Feed({ feed, fresh, now }: { feed: LiveEvent[]; fresh: Set<string>; now: Date }) {
  return (
    <section className="rounded-xl border border-line bg-surface-1 p-5">
      <h2 className="text-sm font-semibold">Live feed</h2>
      {feed.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Page views and events will show up here as they happen</p>
      ) : (
        <ol className="mt-3 max-h-[32rem] divide-y divide-line overflow-y-auto text-sm" aria-label="Recent page views and events">
          {feed.map((e) => {
            const { verb, target } = describeEvent(e);
            const details = visitorDetails(e);
            return (
              <li key={e.id} className={`flex items-start gap-3 py-2 transition-colors duration-1000 ${fresh.has(e.id) ? "bg-accent/5" : ""}`}>
                <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: `hsl(${visitorHue(e.visitor)} 65% 55%)` }} title={`Visitor ${e.visitor}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    <span className="text-muted">{verb} </span>
                    {e.type === "event" ? (
                      <span className="rounded bg-accent/10 px-1 py-px font-mono text-xs text-accent">{target}</span>
                    ) : (
                      <span className="font-medium">{target}</span>
                    )}
                    {e.type === "event" && e.path && <span className="text-muted"> on {e.path}</span>}
                  </p>
                  <p className="truncate text-xs text-muted">
                    Visitor {e.visitor}
                    {details && ` · ${details}`}
                    {e.referrer && ` · from ${e.referrer}`}
                  </p>
                </div>
                <time dateTime={e.ts} className="tabular shrink-0 text-xs text-muted" title={new Date(e.ts).toLocaleString()}>
                  {timeAgo(e.ts, now)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
