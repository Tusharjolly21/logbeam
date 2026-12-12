import { MIN_BUYERS } from "./buyers";
import { MIN_FUNNEL_REACHED } from "./funnels";
import { MIN_SPEED_SAMPLES } from "./speed";
import { SPEED_METRICS, type ImproveInput, type Tip } from "./types";
import { MIN_DEVICE_SESSIONS, MIN_LANDING_SESSIONS } from "./visits";

/**
 * "What LogBeam checked": one line per area, so an empty list is never a mystery. It says whether the area gave tips,
 * looked fine, had too little data to judge, is not set up, or could not be read.
 */

export const CHECK_AREAS = ["problems", "speed", "landing", "devices", "funnels", "buyers"] as const;
export type CheckArea = (typeof CHECK_AREAS)[number];

/**
 * found: gave tips. clear: enough data and nothing to fix. thin: too little data to judge. off: the feature is not
 * set up (an add-on that never sent anything, no funnel saved). failed: could not be read.
 */
export type CheckState = "found" | "clear" | "thin" | "off" | "failed";

/** Why an area is in its state, for its sentence. */
export type CheckWhy =
  | { why: "tips" }
  | { why: "checked"; looked: number }
  | { why: "none_in_period" }
  | { why: "never_sent" }
  | { why: "few_samples" }
  | { why: "few_sessions" }
  | { why: "no_funnels" }
  | { why: "few_reached" }
  | { why: "no_sales" }
  | { why: "few_buyers"; buyers: number }
  | { why: "error" };

export type Check = { area: CheckArea; state: CheckState; tips: number } & CheckWhy;

/** Whether an add-on has ever sent data: false for never, null when storage could not tell. */
export interface AddonsSeen {
  problems: boolean | null;
  vitals: boolean | null;
}

const AREA_OF: Record<Tip["kind"], CheckArea> = {
  broken_page: "problems",
  rage_click: "problems",
  form_left: "problems",
  slow_page: "speed",
  landing_bounce: "landing",
  device_bounce: "devices",
  funnel_leak: "funnels",
  buyer_source: "buyers",
};

export function checksOf(input: ImproveInput, tips: readonly Tip[], failed: ReadonlySet<CheckArea>, seen: AddonsSeen): Check[] {
  const count = (area: CheckArea) => tips.filter((t) => AREA_OF[t.kind] === area).length;
  return CHECK_AREAS.map((area): Check => {
    const n = count(area);
    const base = { area, tips: n };
    if (failed.has(area)) return { ...base, state: "failed", why: "error" };
    if (n > 0) return { ...base, state: "found", why: "tips" };
    switch (area) {
      case "problems": {
        const p = input.problems;
        const any = p && (p.notFound.pages.length > 0 || p.rage.spots.length > 0 || p.forms.forms.length > 0);
        if (any) return { ...base, state: "clear", why: "checked", looked: p.notFound.hits + p.rage.bursts + p.forms.started };
        return seen.problems === false ? { ...base, state: "off", why: "never_sent" } : { ...base, state: "clear", why: "none_in_period" };
      }
      case "speed": {
        const rows = input.speed ? SPEED_METRICS.flatMap((m) => input.speed![m]) : [];
        if (rows.length === 0) return seen.vitals === false ? { ...base, state: "off", why: "never_sent" } : { ...base, state: "clear", why: "none_in_period" };
        const measured = new Set(rows.filter((r) => r.samples >= MIN_SPEED_SAMPLES).map((r) => r.key));
        return measured.size === 0 ? { ...base, state: "thin", why: "few_samples" } : { ...base, state: "clear", why: "checked", looked: measured.size };
      }
      case "landing": {
        const pages = (input.landing?.pages ?? []).filter((p) => p.path !== "" && p.stats.sessions >= MIN_LANDING_SESSIONS);
        return pages.length === 0 ? { ...base, state: "thin", why: "few_sessions" } : { ...base, state: "clear", why: "checked", looked: pages.length };
      }
      case "devices": {
        const d = input.devices;
        const enough = d && d.mobile.sessions >= MIN_DEVICE_SESSIONS && d.desktop.sessions >= MIN_DEVICE_SESSIONS;
        return enough ? { ...base, state: "clear", why: "checked", looked: 2 } : { ...base, state: "thin", why: "few_sessions" };
      }
      case "funnels": {
        const f = input.funnels ?? [];
        if (f.length === 0) return { ...base, state: "off", why: "no_funnels" };
        const busy = f.filter((x) => x.reached.slice(0, -1).some((n) => n >= MIN_FUNNEL_REACHED));
        return busy.length === 0 ? { ...base, state: "thin", why: "few_reached" } : { ...base, state: "clear", why: "checked", looked: busy.length };
      }
      case "buyers": {
        const b = input.buyers;
        if (!b || !b.currency) return { ...base, state: "thin", why: "no_sales" };
        const buyers = b.bySource.reduce((s, r) => s + r.customers, 0);
        if (buyers === 0) return { ...base, state: "thin", why: "no_sales" };
        return buyers < MIN_BUYERS ? { ...base, state: "thin", why: "few_buyers", buyers } : { ...base, state: "clear", why: "checked", looked: buyers };
      }
    }
  });
}
