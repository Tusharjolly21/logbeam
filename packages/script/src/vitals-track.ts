import type { LogBeam } from "./core.js";
import { track } from "./init.js";
import { observeVitals, VITALS_EVENT, type VitalsEnv } from "./vitals.js";

/** Sends the page's Core Web Vitals through a tracker: the instance given, or the one `init()` set up. Call once per page load. */
export function trackVitals(lb?: LogBeam, env?: VitalsEnv) {
  observeVitals((v) => (lb ? lb.track(VITALS_EVENT, { ...v }) : track(VITALS_EVENT, { ...v })), env);
}
