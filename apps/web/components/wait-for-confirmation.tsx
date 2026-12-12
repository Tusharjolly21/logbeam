"use client";

import { useEffect, useState } from "react";
import { watchEmailConfirmation } from "@/lib/confirmation-watch";
import { EMAIL_STATUS_PATH, parseEmailStatus } from "@/lib/email-status";

/**
 * On the "Check your inbox" page: watches this session and opens `next` by itself the moment the address is
 * confirmed, wherever the link was opened (a phone, another browser, another tab). Signed out meanwhile: the
 * login page. Nothing to press, nothing to reload.
 */
export function WaitForConfirmation({ next = "/dashboard" }: { next?: string }) {
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    let controller: AbortController | undefined;
    const stop = watchEmailConfirmation({
      async check() {
        controller = new AbortController();
        const res = await fetch(EMAIL_STATUS_PATH, { cache: "no-store", credentials: "same-origin", signal: controller.signal });
        return parseEmailStatus(res);
      },
      onDone(status) {
        if (status === "confirmed") setConfirmed(true);
        // A full load, so every server layout reads the confirmed session afresh.
        window.location.replace(status === "confirmed" ? next : "/login");
      },
      isVisible: () => document.visibilityState === "visible",
      onWake(wake) {
        document.addEventListener("visibilitychange", wake);
        window.addEventListener("focus", wake);
        window.addEventListener("online", wake);
        return () => {
          document.removeEventListener("visibilitychange", wake);
          window.removeEventListener("focus", wake);
          window.removeEventListener("online", wake);
        };
      },
      now: () => Date.now(),
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (t) => window.clearTimeout(t as number),
    });
    return () => {
      stop();
      controller?.abort();
    };
  }, [next]);

  return (
    <p role="status" aria-live="polite" className="flex items-center justify-center gap-2.5 rounded-xl border border-line bg-surface-1/60 px-3.5 py-2.5 text-sm text-muted">
      <span className="relative flex size-2 shrink-0" aria-hidden>
        <span className="live-ping absolute inset-0 rounded-full bg-good motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-good" />
      </span>
      {confirmed ? "Confirmed. Opening your dashboard…" : "This page opens your dashboard as soon as you confirm, even from your phone."}
    </p>
  );
}
