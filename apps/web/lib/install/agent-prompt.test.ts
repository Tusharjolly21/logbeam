import { installSnippet } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import { addonTag, agentInstallPrompt } from "./agent-prompt";

const base = {
  domain: "nexus-ui.com",
  snippet: installSnippet({ publicKey: "lb_live_abc", mode: "private" }, "https://cdn.logbeam.io/script.js"),
  addons: [],
  docsUrl: "https://logbeam.io/docs",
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
