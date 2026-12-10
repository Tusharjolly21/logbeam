/**
 * @logbeam/script: privacy-friendly analytics for the browser.
 *
 * Most apps call `init()` once on the client and `track()` anywhere:
 *
 *   import { init, track } from "@logbeam/script";
 *   init({ projectKey: "lb_live_..." });
 *   track("signup_completed", { plan: "pro" });
 *
 * `createLogBeam()` and `autoTrack()` are the lower-level building blocks, for apps that manage
 * their own instance.
 */
export { autoTrack, createLogBeam, linkEvent, SESSION_IDLE_MS, trackLinks } from "./core.js";
export type { BrowserLike, CollectionMode, Consent, DocumentLike, KeyValueStore, LogBeam, LogBeamOptions, WindowLike } from "./core.js";
export { flush, getLogBeam, identify, init, page, reset, setConsent, track, visitorId } from "./init.js";
export type { InitOptions } from "./init.js";
export { browserVitalsEnv, createVitalsCollector, observeVitals, VITALS_EVENT } from "./vitals.js";
export type { PerfEntry, Vitals, VitalsCollector, VitalsEnv } from "./vitals.js";
export { trackVitals } from "./vitals-track.js";
export { browserScrollEnv, depthOf, observeScroll, SCROLL_EVENT } from "./scroll.js";
export type { ScrollEnv } from "./scroll.js";
export { trackScroll } from "./scroll-track.js";
export { browserProblemsEnv, describeTarget, fieldName, formName, fromOf, observeProblems, saysNotFound, FORM_LEFT_EVENT, FORM_SENT_EVENT, NOT_FOUND_EVENT, RAGE_CLICK_EVENT } from "./problems.js";
export type { ClickInfo, ElementLike, ProblemReport, ProblemsEnv } from "./problems.js";
export { trackProblems } from "./problems-track.js";
