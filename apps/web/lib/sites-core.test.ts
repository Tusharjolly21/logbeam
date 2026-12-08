import { describe, expect, it } from "vitest";
import { createSiteService } from "@logbeam/sites";
import { createSiteStoreFromEnv, scriptUrl, selfHostedSiteLimit, siteErrorMessage, addonScriptUrl } from "./sites-core";

describe("sites-core", () => {
  it("uses memory in demo mode and needs a database otherwise", async () => {
    expect(() => createSiteStoreFromEnv({})).toThrow(/DATABASE_URL/);
    const svc = createSiteService(createSiteStoreFromEnv({ LOGBEAM_DEMO_DATA: "1" }));
    expect((await svc.create("w", { domain: "a.com" }, { maxSites: 1 })).ok).toBe(true);
  });

  it("reads the site limit with a default of 5", async () => {
    expect(selfHostedSiteLimit({})).toBe(5);
    expect(selfHostedSiteLimit({ LOGBEAM_MAX_SITES: "0" })).toBe(0);
    expect(selfHostedSiteLimit({ LOGBEAM_MAX_SITES: "lots" })).toBe(5);
  });

  it("formats errors and the script url", () => {
    expect(siteErrorMessage("site_limit")).toMatch(/limit/);
    expect(siteErrorMessage("invalid_origins", "Bad origin x")).toBe("Bad origin x");
    expect(scriptUrl({})).toBe("https://cdn.logbeam.io/script.js");
    expect(scriptUrl({ LOGBEAM_SCRIPT_URL: "https://stats.me/s.js" })).toBe("https://stats.me/s.js");
    expect(addonScriptUrl("vitals", {})).toBe("https://cdn.logbeam.io/vitals.js");
    expect(addonScriptUrl("scroll", { LOGBEAM_SCRIPT_URL: "https://stats.me/js/s.js" })).toBe("https://stats.me/js/scroll.js");
  });
});
