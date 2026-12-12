import { installSnippet } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import { addonTag, agentInstallPrompt } from "./agent-prompt";
import { crawlersPrompt, eventsPrompt, IDENTIFY_CALL, identifyPrompt, QUEUE_STUB, revenuePrompt, TRACK_CALL } from "./feature-prompts";
import { suggestedFeatures } from "./feature-marks";
import { chosen, initialSelection, MAY_NOT_APPLY, parseFeatures, selectionOf, SETUP_FEATURES, setupPrompt, type SetupPromptContext, usableSelection } from "./setup-prompt";

const ctx: SetupPromptContext = {
  domain: "nexus-ui.com",
  snippet: installSnippet({ publicKey: "lb_live_abc", mode: "product" }, "https://cdn.logbeam.io/script.js"),
  scriptSrc: "https://cdn.logbeam.io/script.js",
  addonSrc: { vitals: "https://cdn.logbeam.io/vitals.js", scroll: "https://cdn.logbeam.io/scroll.js", problems: "https://cdn.logbeam.io/problems.js" },
  docsUrl: "https://logbeam.io/docs",
  hosts: { script: "https://cdn.logbeam.io", events: "https://collect.logbeam.io" },
  origins: ["https://nexus-ui.com"],
  collector: "https://collect.logbeam.io",
  crawlerUrl: "https://crawl.logbeam.io",
  settingsUrls: { revenue: "https://logbeam.io/dashboard/s1/settings/revenue", crawlers: "https://logbeam.io/dashboard/s1/settings/crawlers" },
};

const count = (text: string, part: string) => text.split(part).length - 1;
const all = setupPrompt(selectionOf(SETUP_FEATURES), ctx)!;

describe("setupPrompt", () => {
  it("is nothing when nothing is chosen", () => {
    expect(setupPrompt(selectionOf([]), ctx)).toBeNull();
  });

  it("with only the script, is exactly the install prompt", () => {
    expect(setupPrompt(selectionOf(["script"]), ctx)).toBe(agentInstallPrompt({ domain: ctx.domain, snippet: ctx.snippet, addons: [], docsUrl: ctx.docsUrl, hosts: ctx.hosts, origins: ctx.origins }));
  });

  it("with only one feature, is exactly that feature page's prompt", () => {
    expect(setupPrompt(selectionOf(["identify"]), ctx)).toBe(identifyPrompt(ctx));
    expect(setupPrompt(selectionOf(["events"]), ctx)).toBe(eventsPrompt(ctx));
    expect(setupPrompt(selectionOf(["revenue"]), ctx)).toBe(revenuePrompt({ ...ctx, settingsUrl: ctx.settingsUrls.revenue }));
    expect(setupPrompt(selectionOf(["crawlers"]), ctx)).toBe(crawlersPrompt({ ...ctx, settingsUrl: ctx.settingsUrls.crawlers }));
  });

  it("with everything, has one part per feature in order, add-ons riding on the script", () => {
    const heads = all.split("\n").filter((l) => l.startsWith("## Part"));
    expect(heads).toEqual([
      "## Part 1: Add the tracking script, with web vitals, scroll depth and site problems",
      "## Part 2: Get the page ready for LogBeam calls",
      "## Part 3: Tell LogBeam who is signed in",
      "## Part 4: Track the key actions as custom events",
      "## Part 5: Send payments to LogBeam",
      "## Part 6: Report AI crawler visits from the server",
    ]);
    const lines = all.split("\n");
    const at = lines.indexOf(ctx.snippet);
    expect(lines.slice(at, at + 4)).toEqual([ctx.snippet, addonTag(ctx.addonSrc.vitals), addonTag(ctx.addonSrc.scroll), addonTag(ctx.addonSrc.problems)]);
  });

  it("carries every feature's calls and endpoints, and the stub and rules only once", () => {
    for (const part of [IDENTIFY_CALL, TRACK_CALL, "https://collect.logbeam.io/v1/revenue", "https://crawl.logbeam.io/v1/crawlers", "Content Security Policy"]) expect(all).toContain(part);
    expect(count(all, QUEUE_STUB)).toBe(1);
    expect(count(all, "Rules:")).toBe(1);
    expect(count(all, "don't commit or push")).toBe(1);
  });

  it("asks for one report covering every part, and never carries a secret", () => {
    expect(all).toContain("- which user details you send");
    expect(all).toContain("so I can add them as goals in LogBeam");
    expect(all).toContain(ctx.settingsUrls.revenue);
    expect(all).toContain(ctx.settingsUrls.crawlers);
    expect(all).not.toMatch(/lb_(srv|rev|crawl)_/);
  });

  it("lets the agent skip parts that don't fit the site, and asks which it skipped", () => {
    expect(all).toContain("If the site has no sign-in or user accounts, skip this part and say so in your report.");
    expect(all).toContain("If the site takes no payments, skip this part and say so in your report.");
    expect(all).toContain("If the site has no server or middleware at all (a purely static export), skip this part and say so in your report.");
    expect(all).not.toContain("change nothing and tell me so");
    expect(all).toContain("- which parts you skipped, and why");
  });

  it("names only the features that really may not fit as skippable", () => {
    const skippable = SETUP_FEATURES.filter((f) => setupPrompt(selectionOf(f === "script" ? ["script"] : ["script", f]), ctx)!.includes("skip this part"));
    expect(skippable).toEqual([...MAY_NOT_APPLY]);
  });

  it("the default for a new site (script plus every suggestion) covers tracking, add-ons, events, goals, payments and crawlers", () => {
    const p = setupPrompt(initialSelection(suggestedFeatures({}, true), false), ctx)!;
    expect(p).toBe(all);
    for (const part of [ctx.snippet, ctx.addonSrc.problems, TRACK_CALL, "purchase_completed", "create_funnel", "logbeam_visitor_id", "/v1/crawlers"]) expect(p).toContain(part);
  });

  it("without the script, adds the chosen add-ons next to the one already installed", () => {
    const p = setupPrompt(selectionOf(["vitals", "events"]), ctx)!;
    expect(p).toContain("## Part 1: Add web vitals");
    expect(p).toContain(`Find where the LogBeam script (${ctx.scriptSrc}) is loaded`);
    expect(p).toContain(addonTag(ctx.addonSrc.vitals));
    expect(p).not.toContain(ctx.snippet);
    expect(p).not.toContain('data-mode="product"');
  });
});

describe("usableSelection", () => {
  it("keeps everything on a site with visitor ids", () => {
    expect(chosen(usableSelection(selectionOf(SETUP_FEATURES), true))).toEqual([...SETUP_FEATURES]);
  });

  it("leaves signed-in users and payments out of a Private mode site's prompt, even when a link asked for them", () => {
    const usable = usableSelection(selectionOf(["script", "identify", "events", "revenue"]), false);
    expect(chosen(usable)).toEqual(["script", "events"]);
    const p = setupPrompt(usable, ctx)!;
    expect(p).not.toContain(IDENTIFY_CALL);
    expect(p).not.toContain("/v1/revenue");
  });
});

describe("selection helpers", () => {
  it("round-trip a selection", () => {
    expect(chosen(selectionOf(["revenue", "script"]))).toEqual(["script", "revenue"]);
  });

  it("read a feature page's ?with= link, dropping unknown names", () => {
    expect(parseFeatures("revenue,identify")).toEqual(["identify", "revenue"]);
    expect(parseFeatures(["events", "nope"])).toEqual(["events"]);
    expect(parseFeatures(undefined)).toEqual([]);
  });

  it("open with the script until the site is live, plus what a feature page asked for", () => {
    expect(chosen(initialSelection([], false))).toEqual(["script"]);
    expect(chosen(initialSelection([], true))).toEqual([]);
    expect(chosen(initialSelection(["revenue"], false))).toEqual(["script", "revenue"]);
    expect(chosen(initialSelection(["revenue"], true))).toEqual(["revenue"]);
  });
});
