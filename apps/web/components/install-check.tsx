"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { installView, nextInstallPoll, type InstallTone } from "@/lib/install-status/status";
import type { InstallStatus } from "@/lib/install-status/types";
import { CheckIcon } from "./icons";

const toneClass: Record<InstallTone, string> = {
  checking: "border-line bg-surface-0",
  waiting: "border-warning/35 bg-warning/10",
  good: "border-good/30 bg-good/5",
};

/**
 * Live "first event received" check under the install snippet. Polls every few seconds while the site is
 * on hold, then once a minute to keep "last event" fresh. Pauses while the tab is hidden.
 * When the first event lands it refreshes the page, so the On hold chip in the header goes away too.
 */
export function InstallCheck({ siteId, domain, initial }: { siteId: string; domain: string; initial: InstallStatus | null }) {
  const router = useRouter();
  const [status, setStatus] = useState<InstallStatus | null>(initial);
  const state = useRef(initial?.state ?? null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let stopped = false;
    let failures = 0;

    async function tick() {
      controller = new AbortController();
      try {
        const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/install-status`, { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw new Error(`install status ${res.status}`);
        const next = (await res.json()) as InstallStatus;
        failures = 0;
        if (state.current === "on_hold" && next.state === "live") router.refresh();
        state.current = next.state;
        setStatus(next);
      } catch {
        if (controller.signal.aborted) return;
        // Keep the last answer on screen; poll again with backoff.
        failures += 1;
      }
      schedule();
    }
    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === "visible") timer = setTimeout(tick, nextInstallPoll(state.current, failures));
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void tick();
      else {
        clearTimeout(timer);
        controller?.abort();
      }
    };

    // Server-rendered status is fresh, so wait one interval; with none, ask now.
    if (initial) schedule();
    else void tick();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // `initial` is only the starting point; later renders must not restart polling.
  }, [siteId, router]);

  const view = installView(status, domain);
  return (
    <div role="status" aria-live="polite" className={`mt-4 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${toneClass[view.tone]}`}>
      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center" aria-hidden>
        {view.tone === "good" ? (
          <CheckIcon className="text-good" />
        ) : (
          <span className="relative flex size-2.5">
            <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden ${view.tone === "waiting" ? "bg-warning" : "bg-muted"}`} />
            <span className={`relative inline-flex size-2.5 rounded-full ${view.tone === "waiting" ? "bg-warning" : "bg-muted"}`} />
          </span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{view.title}</span>
        <span className="block text-muted">{view.detail}</span>
      </span>
    </div>
  );
}
