import { EVENT_NAME_RE } from "@logbeam/shared";
import { describe, expect, it } from "vitest";
import { crawlersPrompt, eventsPrompt, identifyPrompt, QUEUE_STUB, revenuePrompt } from "./feature-prompts";

const scriptSrc = "https://cdn.logbeam.io/script.js";
const all = [
  identifyPrompt({ domain: "nexus-ui.com", scriptSrc }),
  eventsPrompt({ domain: "nexus-ui.com", scriptSrc }),
  revenuePrompt({ domain: "nexus-ui.com", scriptSrc, collector: "https://collect.logbeam.io", settingsUrl: "https://logbeam.io/dashboard/s1/settings/revenue" }),
  crawlersPrompt({ domain: "nexus-ui.com", crawlerUrl: "https://crawl.logbeam.io", settingsUrl: "https://logbeam.io/dashboard/s1/settings/crawlers" }),
];

describe("feature prompts", () => {
  it("name the site, tell the agent to decide instead of asking, and to report back", () => {
    for (const p of all) {
      expect(p).toContain("nexus-ui.com");
      expect(p).toContain("Don't ask me questions");
      expect(p).toContain("don't commit or push");
      expect(p).toMatch(/When you're done, (tell|list)/);
    }
  });

  it("never carry a secret: server keys come from environment variables", () => {
    for (const p of all) expect(p).not.toMatch(/lb_(live|srv|rev|crawl)_/);
    expect(all[2]).toContain("LOGBEAM_REVENUE_KEY");
    expect(all[3]).toContain("LOGBEAM_CRAWLER_KEY");
    expect(all[2]).toContain("Never put the key in browser code");
    expect(all[3]).toContain("Never put the key in browser code");
  });

  it("People: product mode on the tag, identify after sign-in, reset on sign-out, the queue stub", () => {
    const p = all[0];
    expect(p).toContain(`Find the LogBeam script tag (src ${scriptSrc})`);
    expect(p).toContain('data-mode="product"');
    expect(p).toContain('logbeam("identify", user.id');
    expect(p).toContain('logbeam("reset")');
    expect(p).toContain(QUEUE_STUB);
    expect(p).toContain("never passwords");
  });

  it("custom events: example names the collector accepts, and no personal details", () => {
    const p = all[1];
    for (const name of ["signup_completed", "checkout_started"]) expect(EVENT_NAME_RE.test(name)).toBe(true);
    expect(p).toContain('logbeam("track", "signup_completed"');
    expect(p).toContain("Never send names, emails");
    expect(p).toContain("so I can add them as goals");
  });

  it("revenue: provider metadata for Stripe, Dodo and Polar, the revenue API for anything else", () => {
    const p = all[2];
    expect(p).toContain('data-mode="product"');
    expect(p).toContain('logbeam("visitorId")');
    expect(p).toContain("logbeam_visitor_id");
    expect(p).toContain("subscription_data.metadata");
    expect(p).toContain("client_reference_id");
    expect(p).toContain("https://collect.logbeam.io/v1/revenue");
    expect(p).toContain('"amount_cents":4900');
    expect(p).toContain('"type":"refund"');
    expect(p).toContain("https://logbeam.io/dashboard/s1/settings/revenue");
  });

  it("crawlers: server side, in the background, and a stop when there is no server", () => {
    const p = all[3];
    expect(p).toContain("https://crawl.logbeam.io/v1/crawlers");
    expect(p).toContain('"user_agent"');
    expect(p).toContain("waitUntil");
    expect(p).toContain("stop and tell me");
    expect(p).toContain("https://logbeam.io/dashboard/s1/settings/crawlers");
  });

  it("is valid JavaScript, the queue stub", () => {
    const w: { logbeam?: ((...a: unknown[]) => void) & { q?: unknown[] } } = {};
    new Function("window", QUEUE_STUB)(w);
    w.logbeam?.("track", "x");
    expect(w.logbeam?.q).toHaveLength(1);
  });
});
