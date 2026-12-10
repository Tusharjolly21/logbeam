/**
 * The site problems add-on, served as problems.js next to script.js:
 *
 *   <script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_..."></script>
 *   <script defer src="https://cdn.logbeam.io/problems.js"></script>
 *
 * Hands each problem to the tracker with logbeam("track", "lb:...", props), queueing the call when the
 * tracker hasn't loaded yet.
 */
import { observeProblems } from "./problems.js";

type Stub = ((...args: unknown[]) => void) & { q?: unknown[] };
const w = window as unknown as { logbeam?: Stub };

observeProblems((name, props) => {
  const lb: Stub = (w.logbeam =
    w.logbeam ||
    function (...args: unknown[]) {
      (lb.q = lb.q || []).push(args);
    });
  lb("track", name, props);
});
