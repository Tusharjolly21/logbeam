"use client";

import { useEffect } from "react";

/** How often an open dashboard tells LogBeam where it is. Well inside the shortest rule lifetime (a day, for IPv4). */
export const OWN_NETWORK_EVERY_MS = 10 * 60_000;
const KEY = "lb_own_network_at";

/** Whether this browser should report its network now: not reported yet, or longer ago than OWN_NETWORK_EVERY_MS. */
export function ownNetworkDue(last: string | null, now: number): boolean {
  const at = Number(last);
  return !last || !Number.isFinite(at) || now - at >= OWN_NETWORK_EVERY_MS || at > now;
}

/**
 * Keeps the signed-in person's own visits out of their sites on whatever network they are on today, phone or laptop:
 * on load, when the tab comes back into view or back online, and every 10 minutes while it stays open, it asks the
 * server to note this browser's network (POST /api/own-network). Shared across tabs through localStorage, so many open
 * tabs make one call. Renders nothing.
 */
export function OwnNetworkPing() {
  useEffect(() => {
    const report = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      let last: string | null = null;
      try {
        last = localStorage.getItem(KEY);
      } catch {
        // Storage blocked: report on every trigger, still at most once each 10 minutes per tab.
      }
      if (!ownNetworkDue(last, now)) return;
      try {
        localStorage.setItem(KEY, String(now));
      } catch {}
      void fetch("/api/own-network", { method: "POST", keepalive: true }).catch(() => {});
    };
    report();
    const timer = window.setInterval(report, OWN_NETWORK_EVERY_MS);
    document.addEventListener("visibilitychange", report);
    window.addEventListener("online", report);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", report);
      window.removeEventListener("online", report);
    };
  }, []);
  return null;
}
