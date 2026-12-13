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
 * cannot be aimed at the server's own neighbours. Names are not resolved here; the alert job resolves them again
 * right before sending (publicHostCheck), since a public-looking name can point at a private address.
 */
export function safeUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  // "localhost." and "intranet.corp." are the same hosts as without the final dot.
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (!host.includes(".") && isIP(host) === 0) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain)$/.test(host)) return null;
  if (isIP(host) && !isPublicAddress(host)) return null;
  return url;
}

/** Whether an IP address is on the public internet (not loopback, private, link-local, CGNAT, multicast…). */
export function isPublicAddress(ip: string): boolean {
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

/** Answers every address a host name resolves to. */
export type ResolveHost = (host: string) => Promise<string[]>;

/**
 * Before a POST on a self-hosted (Node) server: refuses a URL whose host resolves to any address that is not
 * public, so a name like internal.example.com pointing at 10.0.0.5 can't aim an alert inside the network.
 * On Cloudflare Workers fetch already refuses private addresses (global_fetch_strictly_public), so there is
 * nothing to check and `resolve` is left out.
 */
export async function assertPublicTarget(url: string, resolve: ResolveHost | undefined): Promise<void> {
  if (!resolve) return;
  const host = new URL(url).hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  const addresses = isIP(host) ? [host] : await resolve(host);
  if (addresses.length === 0 || addresses.some((a) => !isPublicAddress(a))) throw new Error(`alert target ${host} does not resolve to a public address`);
}

/** Node's resolver, or undefined on Cloudflare Workers (see assertPublicTarget). */
export function nodeResolver(): ResolveHost | undefined {
  if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") return undefined;
  return async (host) => {
    const { lookup } = await import("node:dns/promises");
    return (await lookup(host, { all: true, verbatim: true })).map((r) => r.address);
  };
}
