"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Slow on purpose: this is a header badge, the Realtime page has the 5 second view. */
const POLL_MS = 30_000;

/** "N online" pill: visitors active in the last 5 minutes, linking to the Realtime page. Hidden until the first answer. */
export function OnlineNow({ siteId }: { siteId: string }) {
  const [visitors, setVisitors] = useState<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let stopped = false;

    async function tick() {
      controller = new AbortController();
      try {
        const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/realtime?count=1`, { signal: controller.signal, cache: "no-store" });
        if (res.ok) setVisitors(((await res.json()) as { visitors: number }).visitors);
      } catch {
        // Keep the last number; the next poll retries.
      }
      schedule();
    }
    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === "visible") timer = setTimeout(tick, POLL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void tick();
      else {
        clearTimeout(timer);
        controller?.abort();
      }
    };

    void tick();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [siteId]);

  if (visitors === null) return null;
  return (
    <Link
      href={`/dashboard/${siteId}/realtime`}
      title="Visitors active in the last 5 minutes"
      aria-label={`${visitors} online`}
      className="inline-flex shrink-0 items-center gap-2 rounded-full border border-good/30 bg-good/10 px-2.5 py-1 text-xs font-medium text-good transition-colors hover:bg-good/15"
    >
      <span className="relative flex size-2" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-good" />
      </span>
      {visitors}
      <span className="max-[460px]:hidden">online</span>
    </Link>
  );
}
