"use client";

// The package's source files, not its index: those import each other with ".js" specifiers (for its npm build),
// which the app's bundler doesn't map to .ts. These four import nothing.
import { autoTrack, browserEnv, createLogBeam, trackLinks, type LogBeam } from "@logbeam/script/src/core";
import { observeProblems } from "@logbeam/script/src/problems";
import { observeScroll, SCROLL_EVENT } from "@logbeam/script/src/scroll";
import { observeVitals, VITALS_EVENT } from "@logbeam/script/src/vitals";
import { useEffect } from "react";
import { OWN_COLLECTION_MODE, OWN_SITE_KEY, ownPageUrl } from "@/lib/analytics/own-site";
import { attachOwnTracker } from "@/lib/analytics/track";

/** One tracker per page load, whatever React re-runs (Strict Mode, layouts remounting). */
let started: LogBeam | null = null;

/**
 * LogBeam for logbeam.io, from the package source (the same code as the CDN script and its add-ons), so page
 * addresses are cleaned before they leave: every customer's dashboard counts as "/dashboard/:site/...", and share
 * tokens never reach analytics. Page views on client-side navigation count by themselves.
 */
export function OwnTracker() {
  useEffect(() => {
    if (started) return;
    const env = browserEnv();
    const lb = createLogBeam({
      projectKey: OWN_SITE_KEY,
      collectionMode: OWN_COLLECTION_MODE,
      env: {
        ...env,
        location: {
          get href() {
            return ownPageUrl(window.location.href);
          },
        },
      },
    });
    started = lb;
    autoTrack(lb);
    trackLinks(lb);
    observeVitals((v) => lb.track(VITALS_EVENT, { ...v }));
    observeScroll((depth) => lb.track(SCROLL_EVENT, { depth }));
    observeProblems((name, props) => lb.track(name, props));
    attachOwnTracker(lb);
  }, []);
  return null;
}
