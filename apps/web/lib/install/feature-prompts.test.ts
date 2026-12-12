import { EVENT_NAME_RE } from "@logbeam/shared";
import { describe, expect, it } from "vitest";
import { crawlersPrompt, eventsPrompt, FUNNEL_EXAMPLE, identifyPrompt, KEY_ACTIONS, QUEUE_STUB, revenuePrompt } from "./feature-prompts";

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
    expect(p).toContain('logbeam("track", "signup_completed"');
    expect(p).toContain("Never send names, emails");
    expect(p).toContain("so I can add them as goals");
  });

  it("custom events: looks for every common key action by a fixed name the collector accepts", () => {
    const p = all[1];
    const names = KEY_ACTIONS.map((a) => a.name);
    expect(names).toEqual(expect.arrayContaining(["signup_completed", "trial_started", "checkout_started", "purchase_completed"]));
    for (const name of names) {
      expect(EVENT_NAME_RE.test(name)).toBe(true);
      expect(name).toMatch(/^[a-z][a-z_]{0,39}$/);
      expect(p).toContain(`- ${name}: when `);
    }
    expect(p).toContain("not on a button click that may still fail");
  });

  it("custom events: makes goals and a buying-path funnel with LogBeam's tools when it has them, and reports the funnel", () => {
    const p = all[1];
    expect(p).toContain("create_goal and create_funnel");
    expect(p).toContain("Check get_goals and get_funnels first");
    expect(p).toContain(FUNNEL_EXAMPLE);
    for (const step of FUNNEL_EXAMPLE.split(" > ")) expect(KEY_ACTIONS.map((a) => a.name)).toContain(step);
    expect(p).toContain("whether you created the goals and funnel or I should");
  });

  it("parts that may not fit the site say how to bow out: no sign-in, no payments", () => {
    expect(all[0]).toContain("If the site has no sign-in or user accounts, change nothing and tell me so.");
    expect(all[2]).toContain("If the site takes no payments, change nothing and tell me so.");
    expect(all[1]).not.toContain("change nothing and tell me so");
  });

  it("server keys: nothing is sent while the key isn't set", () => {
    expect(all[2]).toContain("send nothing while LOGBEAM_REVENUE_KEY isn't set");
    expect(all[3]).toContain("send nothing while LOGBEAM_CRAWLER_KEY isn't set");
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

  it("crawlers: server side, in the background, and nothing to do when there is no server", () => {
    const p = all[3];
    expect(p).toContain("https://crawl.logbeam.io/v1/crawlers");
    expect(p).toContain('"user_agent"');
    expect(p).toContain("waitUntil");
    expect(p).toContain("If the site has no server or middleware at all (a purely static export), change nothing and tell me so.");
    expect(p).toContain("https://logbeam.io/dashboard/s1/settings/crawlers");
  });

  it("is valid JavaScript, the queue stub", () => {
    const w: { logbeam?: ((...a: unknown[]) => void) & { q?: unknown[] } } = {};
    new Function("window", QUEUE_STUB)(w);
    w.logbeam?.("track", "x");
    expect(w.logbeam?.q).toHaveLength(1);
  });
});
