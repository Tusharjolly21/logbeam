"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckIcon, TimerIcon } from "../icons";

const MIN = 60_000;
const HOUR = 60 * MIN;

/** "3h 12m", "45m", "2d 4h". */
export function clockSpan(ms: number): string {
  const m = Math.max(0, Math.floor(ms / MIN));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

/**
 * Where the launch stands, ticking every second: a pulsing "Live" pill with time in and time left over a
 * progress bar that springs forward, "Starts in" before, "Ended" after. Starts from the server's clock so the
 * first paint matches; when the window opens or closes, the page re-reads its data.
 */
export function LaunchClock({ startsAt, endsAt, now: serverNow }: { startsAt: string; endsAt: string; now: string }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  const [now, setNow] = useState(() => Date.parse(serverNow));
  useEffect(() => {
    const skew = Date.parse(serverNow) - Date.now();
    const id = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(id);
  }, [serverNow]);
  const phase = now < start ? "upcoming" : now < end ? "live" : "ended";
  const [seen, setSeen] = useState(phase);
  useEffect(() => {
    if (phase !== seen) {
      setSeen(phase);
      router.refresh();
    }
  }, [phase, seen, router]);
  const progress = Math.min(1, Math.max(0, (now - start) / (end - start)));

  return (
    <div className="w-full min-w-0 sm:w-72">
      <div className="flex items-center justify-between gap-3 text-sm">
        {phase === "live" ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-critical/25 bg-critical/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-critical">
            <span className="relative flex size-2">
              <span className="live-ping absolute inline-flex size-full rounded-full bg-critical" />
              <span className="relative inline-flex size-2 rounded-full bg-critical" />
            </span>
            Live
          </span>
        ) : phase === "upcoming" ? (
          <span className="chip !text-accent">
            <TimerIcon width={13} height={13} />
            Starts in {clockSpan(start - now)}
          </span>
        ) : (
          <span className="chip !text-good">
            <CheckIcon width={13} height={13} />
            Ended
          </span>
        )}
        <span className="tabular-nums text-muted" aria-live="off">
          {phase === "live" ? `${clockSpan(end - now)} left` : phase === "ended" ? `Ran ${clockSpan(end - start)}` : `Runs ${clockSpan(end - start)}`}
        </span>
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-tray" role="progressbar" aria-label="Launch progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <motion.div
          className="h-full rounded-full bg-[linear-gradient(90deg,var(--accent),color-mix(in_srgb,var(--accent)_60%,var(--tone-purple)))]"
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${progress * 100}%` }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 20, mass: 0.9 }}
        />
      </div>
      {phase === "live" && <p className="mt-1.5 text-xs tabular-nums text-muted">{clockSpan(now - start)} in</p>}
    </div>
  );
}
