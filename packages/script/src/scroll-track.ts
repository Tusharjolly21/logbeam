import type { LogBeam } from "./core.js";
import { track } from "./init.js";
import { observeScroll, SCROLL_EVENT, type ScrollEnv } from "./scroll.js";

/** Sends each page view's scroll depth through a tracker: the instance given, or the one `init()` set up. Call once. */
export function trackScroll(lb?: LogBeam, env?: ScrollEnv) {
  observeScroll((depth) => (lb ? lb.track(SCROLL_EVENT, { depth }) : track(SCROLL_EVENT, { depth })), env);
}
