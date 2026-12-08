/**
 * The vitals add-on, served as vitals.js next to script.js:
 *
 *   <script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_..."></script>
 *   <script defer src="https://cdn.logbeam.io/vitals.js"></script>
 *
 * It measures Core Web Vitals and hands them to the tracker with logbeam("track", "web_vitals", ...),
 * queueing the call when the tracker hasn't loaded yet, so the order of the two tags doesn't matter.
 * Kept out of script.js to keep that under 2 KB for sites that don't want it.
 */
import { observeVitals, VITALS_EVENT } from "./vitals.js";

type Stub = ((...args: unknown[]) => void) & { q?: unknown[] };
const w = window as unknown as { logbeam?: Stub };

observeVitals((v) => {
  const lb: Stub = (w.logbeam =
    w.logbeam ||
    function (...args: unknown[]) {
      (lb.q = lb.q || []).push(args);
    });
  lb("track", VITALS_EVENT, v);
});
