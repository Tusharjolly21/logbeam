import { describe, expect, it } from "vitest";
import { OWN_SITE_ADDONS, OWN_SITE_KEY, OWN_SITE_SCRIPT, ownAnalyticsEnabled } from "./own-site";

describe("ownAnalyticsEnabled", () => {
  it("is on only where the app is logbeam.io", () => {
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "https://logbeam.io" })).toBe(true);
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "https://www.logbeam.io/" })).toBe(true);
  });

  it("stays off for self-hosted copies, previews and local development", () => {
    expect(ownAnalyticsEnabled({})).toBe(false);
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "" })).toBe(false);
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "http://localhost:3000" })).toBe(false);
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "https://analytics.example.com" })).toBe(false);
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "https://logbeam.io.example.com" })).toBe(false);
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "http://logbeam.io" })).toBe(false);
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "not a url" })).toBe(false);
  });
});

describe("own site tags", () => {
  it("load the script and its three add-ons from the LogBeam CDN with the site's live key", () => {
    expect(OWN_SITE_SCRIPT).toBe("https://cdn.logbeam.io/script.js");
    expect(OWN_SITE_KEY).toMatch(/^lb_live_/);
    expect(OWN_SITE_ADDONS.map((src) => new URL(src).pathname)).toEqual(["/vitals.js", "/scroll.js", "/problems.js"]);
    for (const src of OWN_SITE_ADDONS) expect(new URL(src).origin).toBe(new URL(OWN_SITE_SCRIPT).origin);
  });
});
