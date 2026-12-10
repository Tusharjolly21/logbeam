import type { LogBeam } from "./core.js";
import { track } from "./init.js";
import { observeProblems, type ProblemsEnv } from "./problems.js";

/** Sends site problems (not found pages, rage clicks, forms left) through a tracker: the instance given, or the one `init()` set up. Call once. */
export function trackProblems(lb?: LogBeam, env?: ProblemsEnv) {
  observeProblems((name, props) => (lb ? lb.track(name, props) : track(name, props)), env);
}
