import { installSnippet } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import { addonTag, agentAddonPrompt, agentInstallPrompt, NOT_FOUND_MARK } from "./agent-prompt";

const base = {
  domain: "nexus-ui.com",
  snippet: installSnippet({ publicKey: "lb_live_abc", mode: "private" }, "https://cdn.logbeam.io/script.js"),
  addons: [],
  docsUrl: "https://logbeam.io/docs",
  hosts: { script: "https://cdn.logbeam.io", events: "https://collect.logbeam.io" },
  origins: ["https://nexus-ui.com", "https://www.nexus-ui.com"],
} as const;

describe("agentInstallPrompt", () => {
  it("carries the site's exact tag, the domain and the guides", () => {
    const prompt = agentInstallPrompt(base);
    expect(prompt).toContain('<script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_abc"></script>');
    expect(prompt).toContain("nexus-ui.com");
    expect(prompt).toContain("https://logbeam.io/docs");
    expect(prompt).toContain("Load this script once");
  });

  it("keeps product mode in the tag", () => {
    const snippet = installSnippet({ publicKey: "lb_live_abc", mode: "product" }, "https://cdn.logbeam.io/script.js");
    expect(agentInstallPrompt({ ...base, snippet })).toContain('data-mode="product"');
  });

  it("adds each chosen add-on right after the tracking tag", () => {
    const prompt = agentInstallPrompt({
      ...base,
      addons: [
        { name: "vitals", src: "https://cdn.logbeam.io/vitals.js" },
        { name: "scroll", src: "https://cdn.logbeam.io/scroll.js" },
      ],
    });
    const lines = prompt.split("\n");
    const at = lines.indexOf(base.snippet);
    expect(lines.slice(at, at + 3)).toEqual([base.snippet, addonTag("https://cdn.logbeam.io/vitals.js"), addonTag("https://cdn.logbeam.io/scroll.js")]);
    expect(prompt).toContain("Load these scripts once");
  });

  it("names where the tag goes in each framework the guides cover", () => {
    const prompt = agentInstallPrompt(base);
    for (const where of ["app/layout.tsx", "next/script", "pages/_app.tsx", "index.html", "src/app.html", "nuxt.config.ts", "Astro"]) expect(prompt).toContain(where);
  });

  it("never asks for the npm package, which is not published", () => {
    const prompt = agentInstallPrompt(base);
    expect(prompt).not.toMatch(/npm install|@logbeam\/script/);
    expect(prompt).toContain("Don't install a package");
  });
});

describe("agentInstallPrompt, lessons from a real run", () => {
  const prompt = agentInstallPrompt(base);

  it("names both hosts a Content Security Policy must allow, so the agent need not guess the event host", () => {
    expect(prompt).toContain("Content Security Policy");
    expect(prompt).toContain("add https://cdn.logbeam.io to script-src and https://collect.logbeam.io to connect-src");
  });

  it("says localhost is refused on purpose and which origins are accepted", () => {
    expect(prompt).toContain("only accepts events from https://nexus-ui.com and https://www.nexus-ui.com");
    expect(prompt).toContain("localhost are refused on purpose");
  });

  it("asks the agent to decide and report instead of asking, and not to push on its own", () => {
    expect(prompt).toContain("Don't ask me questions");
    expect(prompt).toContain("don't commit or push unless I ask");
  });

  it("reads naturally with one origin or several", () => {
    expect(agentInstallPrompt({ ...base, origins: ["https://a.com"] })).toContain("only accepts events from https://a.com,");
    expect(agentInstallPrompt({ ...base, origins: ["https://a.com", "https://b.com", "https://c.com"] })).toContain("from https://a.com, https://b.com and https://c.com,");
  });
});

describe("agentAddonPrompt", () => {
  it("adds one add-on tag next to the existing script, and nothing else", () => {
    const prompt = agentAddonPrompt({ domain: "nexus-ui.com", addon: "vitals", src: "https://cdn.logbeam.io/vitals.js", scriptSrc: "https://cdn.logbeam.io/script.js" });
    expect(prompt).toContain("web vitals");
    expect(prompt).toContain("nexus-ui.com");
    expect(prompt).toContain(addonTag("https://cdn.logbeam.io/vitals.js"));
    expect(prompt).toContain("https://cdn.logbeam.io/script.js");
    expect(prompt).not.toMatch(/data-key|npm install/);
  });

  it("asks to mark a not found page that doesn't say so, only for the problems add-on", () => {
    const args = { domain: "nexus-ui.com", src: "https://cdn.logbeam.io/problems.js", scriptSrc: "https://cdn.logbeam.io/script.js" };
    const problems = agentAddonPrompt({ ...args, addon: "problems" });
    expect(problems).toContain("site problems");
    expect(problems).toContain(addonTag("https://cdn.logbeam.io/problems.js"));
    expect(problems).toContain(NOT_FOUND_MARK);
    expect(agentAddonPrompt({ ...args, addon: "scroll", src: "https://cdn.logbeam.io/scroll.js" })).not.toContain(NOT_FOUND_MARK);
    const install = agentInstallPrompt({ ...base, addons: [{ name: "problems", src: args.src }] });
    expect(install).toContain(NOT_FOUND_MARK);
    expect(agentInstallPrompt(base)).not.toContain(NOT_FOUND_MARK);
  });
});
