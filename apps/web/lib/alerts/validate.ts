import { isIP } from "node:net";
import { ALERT_CHANNELS, ALERT_KINDS, MAX_THRESHOLD, type AlertChannel, type AlertKind } from "./types";

export interface AlertInput {
  kind: AlertKind;
  threshold: number;
  channel: AlertChannel;
  /** The Slack or webhook URL as given; "" for email. */
  target: string;
}

export type ParsedAlert = { ok: true; value: AlertInput } | { ok: false; error: string };

const MAX_URL = 2048;

/** Checks an alert as sent to the API. */
export function parseAlertInput(body: Record<string, unknown>): ParsedAlert {
  const { kind, threshold, channel, target } = body;
  if (typeof kind !== "string" || !(ALERT_KINDS as readonly string[]).includes(kind)) return { ok: false, error: `kind must be one of: ${ALERT_KINDS.join(", ")}.` };
  if (typeof threshold !== "number" || !Number.isInteger(threshold) || threshold < 1 || threshold > MAX_THRESHOLD) {
    return { ok: false, error: `threshold must be a whole number of visitors from 1 to ${MAX_THRESHOLD}.` };
  }
  if (typeof channel !== "string" || !(ALERT_CHANNELS as readonly string[]).includes(channel)) return { ok: false, error: `channel must be one of: ${ALERT_CHANNELS.join(", ")}.` };
  if (channel === "email") {
    if (target !== undefined && target !== "") return { ok: false, error: "Email alerts go to the workspace's owners and admins; leave target out." };
    return { ok: true, value: { kind: kind as AlertKind, threshold, channel, target: "" } };
  }
  if (typeof target !== "string" || target.length > MAX_URL) return { ok: false, error: "Pass target, the URL to send the alert to." };
  const url = safeUrl(target);
  if (!url) return { ok: false, error: "target must be a public https:// URL." };
  if (channel === "slack" && (url.hostname !== "hooks.slack.com" || !url.pathname.startsWith("/services/"))) {
    return { ok: false, error: "A Slack target is an incoming webhook URL: https://hooks.slack.com/services/..." };
  }
  return { ok: true, value: { kind: kind as AlertKind, threshold, channel: channel as AlertChannel, target: url.toString() } };
}

/**
 * The URL when LogBeam may POST to it: https, no credentials, default port, and a public host. Refuses names and
 * address literals that point inside a network (localhost, private, link-local and similar ranges), so an alert
 * cannot be aimed at the server's own neighbours. Names are not resolved here: hosts on Workers cannot reach
 * private networks anyway, and self-hosted installs should send outbound traffic through their egress rules.
 */
export function safeUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host.includes(".") && isIP(host) === 0) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain)$/.test(host)) return null;
  if (isIP(host) && !isPublicAddress(host)) return null;
  return url;
}

function isPublicAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number, number, number];
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  if (v6 === "::" || v6 === "::1") return false;
  // IPv4-mapped and -compatible forms carry an IPv4 address: judge that one.
  const mapped = /^::(ffff:)?(\d+\.\d+\.\d+\.\d+)$/.exec(v6);
  if (mapped) return isPublicAddress(mapped[2]!);
  if (/^::ffff:/.test(v6)) return false;
  return !/^(fc|fd|fe[89ab]|ff)/.test(v6);
}
