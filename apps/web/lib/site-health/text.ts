import type { RefusalSignal } from "@logbeam/sites";
import { installPath } from "../install/paths";
import type { HealthProblem } from "./types";

/** What a notice says and where its button goes. Plain words: the owner may not be a developer. */
export interface HealthText {
  title: string;
  body: string;
  /** What to do about it. */
  fix: string;
  action: { label: string; href: string };
}

const generalSettings = (siteId: string) => `/dashboard/${encodeURIComponent(siteId)}/settings`;

/** "3:12 PM, Dec 9" in the site's time zone; the zone name is added where the reader may be elsewhere. */
export function formatTime(at: Date, timeZone: string, withZone = false): string {
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", month: "short", day: "numeric", ...(withZone ? { timeZoneName: "short" } : {}) }).format(at);
  try {
    return fmt(timeZone);
  } catch {
    return fmt("UTC");
  }
}

/** "about 25 visits an hour", "about 1 visit an hour", "a few visits a day". */
function aboutPerHour(n: number): string {
  if (n < 1) return "a few visits a day";
  const r = n < 10 ? Math.round(n) : n < 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10;
  return `about ${r.toLocaleString("en-US")} ${r === 1 ? "visit" : "visits"} an hour`;
}

/** Why visits are refused, and what fixes it. */
export function refusalText(reason: RefusalSignal, detail: string, domain: string, siteId: string): Omit<HealthText, "title"> & { headline: string } {
  const settings = { label: "Open site settings", href: generalSettings(siteId) };
  const install = { label: "Open Install", href: installPath(siteId) };
  switch (reason) {
    case "origin_not_allowed":
      return {
        headline: detail ? `Visits from ${detail} are being turned away` : `Visits to ${domain} are being turned away`,
        body: `${detail || "That address"} is not in this site's allowed origins, so LogBeam does not count visits that come from it.`,
        fix: `If ${detail || "that address"} is your site, add it under Allowed origins in site settings. Counting starts again right away.`,
        action: settings,
      };
    case "not_allowed_in_private_mode":
      return {
        headline: `Visits to ${domain} are being turned away`,
        body: `The LogBeam tag sends visitor ids (data-mode="product"), but this site is set to Private mode, which keeps none.`,
        fix: `Switch the site to Product mode in site settings, or remove data-mode="product" from the tag.`,
        action: settings,
      };
    case "url_origin_mismatch":
      return {
        headline: `Visits to ${domain} are being turned away`,
        body: "The tag reports page addresses on a different domain than the page it runs on. A proxy or a rewritten copy of the script usually causes this.",
        fix: "Load the LogBeam tag on your pages exactly as the Install page gives it.",
        action: install,
      };
    case "invalid_json":
    case "invalid_batch":
    case "payload_too_large":
      return {
        headline: `Visits to ${domain} are being turned away`,
        body: "LogBeam receives data from your site that it cannot read, so it cannot count those visits.",
        fix: "Load the LogBeam tag exactly as the Install page gives it. If you host your own copy of the script, replace it with the current one.",
        action: install,
      };
  }
}

/** The notice for a site's current problem. */
export function problemText(p: HealthProblem, site: { id: string; domain: string; timezone: string }): HealthText {
  if (p.kind === "refused") {
    const r = refusalText(p.reason, p.detail, site.domain, site.id);
    const since = p.lastEventAt ? ` No visit has been counted since ${formatTime(p.lastEventAt, site.timezone)}.` : "";
    return { title: r.headline, body: `${r.body}${since}`, fix: r.fix, action: r.action };
  }
  return {
    title: `${site.domain} stopped sending visits`,
    body: `No visit has been counted since ${formatTime(p.lastEventAt, site.timezone)}. At this time of day it usually gets ${aboutPerHour(p.usualPerHour)}.`,
    fix: "Check that the site loads and that the LogBeam tag is still on its pages. The Install page shows each new visit as it arrives.",
    action: { label: "Check the install", href: installPath(site.id) },
  };
}

/** The Product mode tag notice: the site keeps ids, its tag does not send them yet. */
export function tagIdsText(siteId: string, publicKeyTag: string): HealthText & { tag: string } {
  return {
    title: "Your tag still needs data-mode=\"product\"",
    body: "This site is in Product mode, but the LogBeam tag on your pages sends no visitor ids. Visits are still counted, but People and Revenue cannot link them to signed-in users.",
    fix: "Replace the tag on your pages with this one:",
    action: { label: "Open Install", href: installPath(siteId) },
    tag: publicKeyTag,
  };
}
