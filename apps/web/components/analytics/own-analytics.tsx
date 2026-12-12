import Script from "next/script";
import { OWN_SITE_ADDONS, OWN_SITE_KEY, OWN_SITE_SCRIPT, ownAnalyticsEnabled } from "@/lib/analytics/own-site";

/**
 * LogBeam on logbeam.io itself, on every page: the tracking script and its add-ons. Page views on client-side
 * navigation count by themselves. Renders nothing anywhere else (see ownAnalyticsEnabled).
 */
export function OwnAnalytics() {
  if (!ownAnalyticsEnabled(process.env)) return null;
  return (
    <>
      <Script defer src={OWN_SITE_SCRIPT} data-key={OWN_SITE_KEY} strategy="afterInteractive" />
      {/* The add-ons queue their calls until the script has loaded, so their order doesn't matter. */}
      {OWN_SITE_ADDONS.map((src) => (
        <Script key={src} defer src={src} strategy="afterInteractive" />
      ))}
    </>
  );
}
