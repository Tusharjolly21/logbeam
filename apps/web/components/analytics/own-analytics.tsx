import { ownAnalyticsEnabled } from "@/lib/analytics/own-site";
import { OwnTracker } from "./own-tracker";

/**
 * LogBeam on logbeam.io itself, on every page: page views, page speed, scroll depth and site problems. Renders
 * nothing anywhere else (see ownAnalyticsEnabled), so no tracking code runs on self-hosted copies or locally.
 */
export function OwnAnalytics() {
  return ownAnalyticsEnabled(process.env) ? <OwnTracker /> : null;
}
