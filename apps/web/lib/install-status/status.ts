import { timeAgo } from "../realtime/format";
import type { InstallState, InstallStatus } from "./types";

export function toInstallStatus(lastEventAt: Date | null, now: Date): InstallStatus {
  return { now: now.toISOString(), state: lastEventAt ? "live" : "on_hold", lastEventAt: lastEventAt?.toISOString() ?? null };
}

/** Polling while waiting for the first event: quick, so the check turns green within seconds of the first visit. */
export const WAITING_POLL_MS = 3_000;
/** Once live, only the "last event" time needs refreshing. */
export const LIVE_POLL_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;

/** Delay before the next status poll: by state when healthy, doubling up to a minute after consecutive failures. */
export function nextInstallPoll(state: InstallState | null, failures: number): number {
  if (state === "live") return LIVE_POLL_MS;
  return Math.min(MAX_BACKOFF_MS, WAITING_POLL_MS * 2 ** Math.max(0, failures));
}

export type InstallTone = "checking" | "waiting" | "good";

export interface InstallView {
  tone: InstallTone;
  title: string;
  detail: string;
}

/** What the install check says. `status` is null before the first answer arrives. */
export function installView(status: InstallStatus | null, domain: string): InstallView {
  if (!status) return { tone: "checking", title: "Checking for events", detail: `Looking for the first visit from ${domain}.` };
  if (status.state === "on_hold" || !status.lastEventAt) {
    return {
      tone: "waiting",
      title: "Waiting for the first event",
      detail: `Add the snippet, then open ${domain} in a browser. This check updates by itself.`,
    };
  }
  return { tone: "good", title: "Receiving events", detail: `Last event ${timeAgo(status.lastEventAt, new Date(status.now))}.` };
}
