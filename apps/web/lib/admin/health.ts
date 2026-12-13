import { isRefusalSignal } from "@logbeam/sites";
import type { IncidentRecord, JobTraces, SignalRecord } from "./types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** How far back the health page reads fixed problems and signals. */
export const HEALTH_DAYS = 7;

/** What a collector signal means, in plain words. Unknown signals show as they are. */
export function signalLabel(signal: string, detail = ""): string {
  switch (signal) {
    case "origin_not_allowed":
      return detail ? `Visits from ${detail}, not an allowed address` : "Visits from an address that is not allowed";
    case "url_origin_mismatch":
      return "Page addresses on another domain than the page";
    case "invalid_json":
    case "invalid_batch":
      return "Data LogBeam cannot read";
    case "payload_too_large":
      return "Batches too large to take";
    case "ids_missing":
      return "Product mode site, but the tag sends no visitor ids";
    default:
      return signal;
  }
}

export interface IncidentView {
  record: IncidentRecord;
  open: boolean;
  title: string;
  /** One line on what is wrong: the last visit and the usual pace, or why visits are refused. */
  detail: string;
}

export function incidentView(r: IncidentRecord): IncidentView {
  const open = r.resolvedAt === null;
  if (r.kind === "refused") return { record: r, open, title: "Turning visits away", detail: signalLabel(r.reason, r.detail) };
  const usual = r.usualPerHour === null ? "" : `usually about ${Math.max(1, Math.round(r.usualPerHour)).toLocaleString("en")} an hour`;
  return { record: r, open, title: "Stopped counting", detail: usual ? `No visits, ${usual}` : "No visits" };
}

/**
 * Signals worth a look: refusals, and Product mode sites whose tag sends no ids unless the same site has sent ids
 * since (an updated tag). Newest first.
 */
export function problemSignals(signals: readonly SignalRecord[]): SignalRecord[] {
  const idsSince = new Map<string, number>();
  for (const s of signals) if (s.signal === "ids_present") idsSince.set(s.siteId, Math.max(idsSince.get(s.siteId) ?? 0, s.lastSeenAt.getTime()));
  return signals
    .filter((s) => isRefusalSignal(s.signal) || (s.signal === "ids_missing" && (idsSince.get(s.siteId) ?? 0) < s.lastSeenAt.getTime()))
    .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime());
}

export type JobState = "good" | "sent" | "late" | "failing" | "quiet";

export interface JobRow {
  key: string;
  label: string;
  /** How often it runs, as people say it. */
  every: string;
  lastAt: Date | null;
  state: JobState;
  note: string;
}

/**
 * The background jobs and the newest trace each left. Only the hourly usage count is expected to leave one every
 * run; the emails only leave one when there was something to send, so a long gap there is "quiet", not late.
 */
export function jobRows(j: JobTraces, now: Date): JobRow[] {
  const ago = (d: Date | null) => (d ? now.getTime() - d.getTime() : Infinity);
  const sent = (d: Date | null): JobState => (d ? "sent" : "quiet");
  return [
    {
      key: "usage",
      label: "Usage counting",
      every: "Hourly",
      lastAt: j.usageCountedAt,
      state: ago(j.usageCountedAt) <= 2 * HOUR ? "good" : "late",
      note: j.usageCountedAt ? "Counts each workspace's events against its plan" : "Nothing counted yet",
    },
    {
      key: "health",
      label: "Site health emails",
      every: "Every 10 minutes",
      lastAt: j.healthEmailAt,
      state: sent(j.healthEmailAt),
      note: j.healthEmailAt ? "Last email to an owner whose site had a problem" : "No site has had a problem yet",
    },
    {
      key: "traffic",
      label: "Traffic alerts",
      every: "Hourly",
      lastAt: j.trafficAlertAt,
      state: sent(j.trafficAlertAt),
      note: j.trafficAlertAt ? "Last alert that fired" : "No alert has fired yet",
    },
    {
      key: "reports",
      label: "Email reports",
      every: "Weekly and monthly",
      lastAt: j.reportSentAt,
      state: sent(j.reportSentAt),
      note: j.reportsLastWeek ? `${j.reportsLastWeek.toLocaleString("en")} sent in the last 7 days` : "None sent in the last 7 days",
    },
    {
      key: "limits",
      label: "Plan limit emails",
      every: "Hourly",
      lastAt: j.usageAlertAt,
      state: sent(j.usageAlertAt),
      note: j.usageAlertAt ? "Last 80% or 100% email" : "No one has reached 80% yet",
    },
    {
      key: "exports",
      label: "Warehouse exports",
      every: "Daily",
      lastAt: j.exports.lastRunAt,
      state: j.exports.failing ? "failing" : j.exports.total ? (ago(j.exports.lastRunAt) <= 2 * DAY ? "good" : "late") : "quiet",
      note: j.exports.total
        ? `${j.exports.total} set up${j.exports.failing ? `, ${j.exports.failing} stopped with an error` : ""}`
        : "No site exports yet",
    },
  ];
}

export interface HealthSummary {
  open: number;
  stopped: number;
  refused: number;
  fixed: number;
  /** Problem signals seen in the last day. */
  signalsToday: number;
  /** Open problems the owner has not been emailed about (cooldown or not sent yet). */
  notEmailed: number;
  jobsNeedingLook: number;
}

export function healthSummary(incidents: readonly IncidentView[], signals: readonly SignalRecord[], jobs: readonly JobRow[], now: Date): HealthSummary {
  const open = incidents.filter((i) => i.open);
  return {
    open: open.length,
    stopped: open.filter((i) => i.record.kind === "stopped").length,
    refused: open.filter((i) => i.record.kind === "refused").length,
    fixed: incidents.length - open.length,
    signalsToday: signals.filter((s) => now.getTime() - s.lastSeenAt.getTime() < DAY).length,
    notEmailed: open.filter((i) => i.record.notifiedAt === null).length,
    jobsNeedingLook: jobs.filter((j) => j.state === "late" || j.state === "failing").length,
  };
}
