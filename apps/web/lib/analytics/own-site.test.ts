import { describe, expect, it } from "vitest";
import { OWN_SITE_KEY, ownAnalyticsEnabled, ownPagePath, ownPageUrl } from "./own-site";

describe("ownAnalyticsEnabled", () => {
  it("is on only where the app is logbeam.io", () => {
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "https://logbeam.io" })).toBe(true);
    expect(ownAnalyticsEnabled({ LOGBEAM_APP_URL: "https://www.logbeam.io/" })).toBe(true);
    expect(OWN_SITE_KEY).toMatch(/^lb_live_/);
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

describe("ownPagePath", () => {
  const site = "3e46a7d2-0c1b-4f55-9a77-0d1e2f3a4b5c";

  it("rolls every site's dashboard up into one page per screen", () => {
    expect(ownPagePath(`/dashboard/${site}`)).toBe("/dashboard/:site");
    expect(ownPagePath(`/dashboard/${site}/`)).toBe("/dashboard/:site/");
    expect(ownPagePath(`/dashboard/${site}/settings/revenue`)).toBe("/dashboard/:site/settings/revenue");
    expect(ownPagePath(`/dashboard/${site}/pages`)).toBe("/dashboard/:site/pages");
  });

  it("replaces the ids of goals, launches, people and visitors too", () => {
    expect(ownPagePath(`/dashboard/${site}/goals/g1`)).toBe("/dashboard/:site/goals/:goal");
    expect(ownPagePath(`/dashboard/${site}/launch/l1`)).toBe("/dashboard/:site/launch/:launch");
    expect(ownPagePath(`/dashboard/${site}/people/p1`)).toBe("/dashboard/:site/people/:person");
    expect(ownPagePath(`/dashboard/${site}/visitors/v1`)).toBe("/dashboard/:site/visitors/:visitor");
    expect(ownPagePath(`/dashboard/${site}/goals`)).toBe("/dashboard/:site/goals");
  });

  it("never reports share or recap tokens", () => {
    expect(ownPagePath("/share/s3cr3t")).toBe("/share/:token");
    expect(ownPagePath("/share/s3cr3t/embed")).toBe("/share/:token/embed");
    expect(ownPagePath("/recap/s3cr3t")).toBe("/recap/:token");
  });

  it("leaves pages without ids alone", () => {
    for (const p of ["/", "/pricing", "/dashboard", "/docs/install/nextjs", "/glossary/bounce-rate", "/compare/plausible", "/billing", "/sites/new"]) {
      expect(ownPagePath(p)).toBe(p);
    }
  });
});

describe("ownPageUrl", () => {
  it("cleans the path and keeps the origin, query and fragment", () => {
    expect(ownPageUrl("https://logbeam.io/dashboard/abc/pages?path=%2F#logbeam=ignore")).toBe("https://logbeam.io/dashboard/:site/pages?path=%2F#logbeam=ignore");
    expect(ownPageUrl("https://logbeam.io/pricing?utm_source=x")).toBe("https://logbeam.io/pricing?utm_source=x");
  });
});

describe("logbeam.io's own tracker mode", () => {
  it("matches the logbeam.io site's Product mode, so its visits carry ids", async () => {
    const { OWN_COLLECTION_MODE } = await import("./own-site");
    expect(OWN_COLLECTION_MODE).toBe("product");
  });
});
