import { describe, expect, it } from "vitest";
import { crawlersSetup, eventsSetup, identifySetup, revenueSetup, vitalsSetup } from "./setup-props";

const site = { id: "s1", domain: "nexus-ui.com" };
const env = { LOGBEAM_SCRIPT_URL: "https://cdn.example.com/lb/script.js", LOGBEAM_APP_URL: "https://app.example.com", LOGBEAM_COLLECTOR_URL: "https://in.example.com/", LOGBEAM_CRAWLER_URL: "https://bots.example.com" };

describe("setup props", () => {
  it("use the deployment's script, collector and crawler hosts", () => {
    expect(identifySetup(site, env).prompt).toContain("src https://cdn.example.com/lb/script.js");
    expect(eventsSetup(site, env).prompt).toContain("https://cdn.example.com/lb/script.js");
    expect(revenueSetup(site, env).prompt).toContain("https://in.example.com/v1/revenue");
    expect(crawlersSetup(site, env).prompt).toContain("https://bots.example.com/v1/crawlers");
  });

  it("link to the site's own settings, in the app and in the prompt", () => {
    expect(revenueSetup(site, env).settingsPath).toBe("/dashboard/s1/settings/revenue");
    expect(revenueSetup(site, env).prompt).toContain("https://app.example.com/dashboard/s1/settings/revenue");
    expect(crawlersSetup(site, env).settingsPath).toBe("/dashboard/s1/settings/crawlers");
    expect(crawlersSetup(site, env).prompt).toContain("https://app.example.com/dashboard/s1/settings/crawlers");
  });

  it("default to LogBeam Cloud", () => {
    expect(crawlersSetup(site, {}).prompt).toContain("https://crawl.logbeam.io/v1/crawlers");
    expect(revenueSetup(site, {}).prompt).toContain("https://collect.logbeam.io/v1/revenue");
  });

  it("web vitals: the add-on tag next to the script", () => {
    const v = vitalsSetup(site, env);
    expect(v.tag).toBe('<script defer src="https://cdn.example.com/lb/vitals.js"></script>');
    expect(v.prompt).toContain(v.tag);
  });

  it("each link to Install settings with that feature ticked, to set it up with others", () => {
    expect(identifySetup(site, env).everythingHref).toBe("/dashboard/s1/settings/install?with=identify#setup-everything");
    expect(eventsSetup(site, env).everythingHref).toContain("?with=events");
    expect(revenueSetup(site, env).everythingHref).toContain("?with=revenue");
    expect(crawlersSetup(site, env).everythingHref).toContain("?with=crawlers");
    expect(vitalsSetup(site, env).everythingHref).toContain("?with=vitals");
  });
});
