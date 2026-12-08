/**
 * The scroll depth add-on, served as scroll.js next to script.js:
 *
 *   <script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_..."></script>
 *   <script defer src="https://cdn.logbeam.io/scroll.js"></script>
 *
 * Hands each page view's depth to the tracker with logbeam("track", "scroll_depth", { depth }),
 * queueing the call when the tracker hasn't loaded yet.
 */
import { observeScroll, SCROLL_EVENT } from "./scroll.js";

type Stub = ((...args: unknown[]) => void) & { q?: unknown[] };
const w = window as unknown as { logbeam?: Stub };

observeScroll((depth) => {
  const lb: Stub = (w.logbeam =
    w.logbeam ||
    function (...args: unknown[]) {
      (lb.q = lb.q || []).push(args);
    });
  lb("track", SCROLL_EVENT, { depth });
});
