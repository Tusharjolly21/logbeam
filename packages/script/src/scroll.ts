/**
 * Scroll depth for LogBeam: how far down each page the visitor got, as a whole percent, sent once
 * per page view as a `scroll_depth` event when the visitor leaves the page (it is hidden or closed, or
 * a single-page app moves to another page with pushState). Like web vitals, it goes through the
 * tracker and LogBeam keeps it apart from traffic and the plan's events.
 *
 * Script tag, next to the tracker:
 *   <script defer src="https://cdn.logbeam.io/scroll.js"></script>
 *
 * npm, after init():
 *   import { trackScroll } from "@logbeam/script";
 *   trackScroll();
 *
 * Back and forward navigation changes the URL before any script hears of it, so the page left that
 * way is not measured; the next page is.
 */
export const SCROLL_EVENT = "scroll_depth";

/** How far down the page the bottom of the window is, 0..100. A page that fits the window is 100. */
export function depthOf(scrolled: number, viewport: number, height: number): number {
  return height <= viewport ? 100 : Math.max(0, Math.min(100, Math.round(((scrolled + viewport) / height) * 100)));
}

export interface ScrollEnv {
  /** The current depth (see depthOf). */
  depth(): number;
  onScroll(fn: () => void): void;
  /** `leave` runs when the page is hidden, closed, or about to change by pushState; `arrive` after a new page is shown. Leave runs before the tracker's own flush. */
  onNavigate(leave: () => void, arrive: () => void): void;
}

/** Calls `report` with the deepest point reached, once per page view. */
export function observeScroll(report: (depth: number) => void, env: ScrollEnv = browserScrollEnv()) {
  let max = env.depth();
  let sent = false;
  env.onScroll(() => {
    max = Math.max(max, env.depth());
  });
  env.onNavigate(
    () => {
      if (sent) return;
      sent = true;
      report(Math.max(max, env.depth()));
    },
    () => {
      sent = false;
      max = 0;
    },
  );
}

export function browserScrollEnv(w: Window = window): ScrollEnv {
  const doc = w.document;
  return {
    depth: () => depthOf(w.scrollY, w.innerHeight, doc.documentElement.scrollHeight),
    onScroll: (fn) => w.addEventListener("scroll", fn, { passive: true }),
    onNavigate(leave, arrive) {
      // Capture phase, so these run before the tracker's own listeners flush its queue.
      doc.addEventListener("visibilitychange", () => doc.visibilityState === "hidden" && leave(), true);
      w.addEventListener("pagehide", leave, true);
      w.addEventListener("popstate", arrive, true);
      const push = w.history.pushState;
      w.history.pushState = function (this: History, ...args: Parameters<History["pushState"]>) {
        leave();
        const result = push.apply(this, args);
        arrive();
        return result;
      };
    },
  };
}
