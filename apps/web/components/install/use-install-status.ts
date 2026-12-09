"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { nextInstallPoll } from "@/lib/install-status/status";
import type { InstallStatus } from "@/lib/install-status/types";

/**
 * The site's live "first event received" status. Polls every few seconds while the site is on hold, then once a
 * minute to keep "last event" fresh, and pauses while the tab is hidden. When the first event lands it refreshes the
 * page, so the Finish setup chip in the header goes away too.
 */
export function useInstallStatus(siteId: string, initial: InstallStatus | null): InstallStatus | null {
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

  return status;
}
