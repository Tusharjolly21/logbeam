import { formatCount } from "../format";
import { DROP_WINDOW_MINUTES, SPIKE_WINDOW_MINUTES, type AlertChannel, type AlertKind, type TrafficAlert } from "./types";

/** What the settings screen shows of an alert: never the URL or the secret. */
export interface AlertRow {
  id: string;
  kind: AlertKind;
  channel: AlertChannel;
  /** "500 or more visitors within an hour". */
  rule: string;
  /** "Email to owners and admins", or the URL's host. */
  destination: string;
  lastFiredAt: string | null;
}

/** "an hour", "24 hours", "30 minutes": for "within …". */
export function windowWords(minutes: number): string {
  if (minutes === 60) return "an hour";
  return minutes % 60 === 0 ? `${minutes / 60} hours` : `${minutes} minutes`;
}

/** "the last hour", "the last 24 hours", "the last 30 minutes". */
export function lastWindowWords(minutes: number): string {
  return minutes === 60 ? "the last hour" : `the last ${windowWords(minutes)}`;
}

export function alertRule(kind: AlertKind, threshold: number): string {
  return kind === "spike"
    ? `${formatCount(threshold)} or more visitors within ${windowWords(SPIKE_WINDOW_MINUTES)}`
    : `Fewer than ${formatCount(threshold)} visitors in ${DROP_WINDOW_MINUTES / 60} hours, after a day at or above it`;
}

/** `extras`: confirmed extra addresses of the site, which get email alerts too. */
export function alertDestination(channel: AlertChannel, targetHint: string, extras = 0): string {
  if (channel === "email") return extras > 0 ? `Email to owners, admins and ${extras} more` : "Email to the workspace's owners and admins";
  return channel === "slack" ? `Slack · ${targetHint}` : `Webhook · ${targetHint}`;
}

export function toAlertRow(a: TrafficAlert, extras = 0): AlertRow {
  return { id: a.id, kind: a.kind, channel: a.channel, rule: alertRule(a.kind, a.threshold), destination: alertDestination(a.channel, a.targetHint, extras), lastFiredAt: a.lastFiredAt?.toISOString() ?? null };
}

/** parseAlertInput's messages name API fields; the form speaks about what the person typed. */
export function alertFormError(error: string): string {
  if (error.startsWith("threshold")) return "Enter a whole number of visitors, 1 or more.";
  if (error.startsWith("A Slack target")) return "Paste a Slack incoming webhook URL. It starts with https://hooks.slack.com/services/.";
  if (error.startsWith("target must be") || error.startsWith("Pass target")) return "Paste a public https:// address.";
  return error;
}
