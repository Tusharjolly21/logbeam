import { describe, expect, it } from "vitest";
import { installSiteProps } from "./panel-props";

const site = { id: "s1", domain: "nexus-ui.com", publicKey: "lb_live_abc", mode: "private" as const };
const env = { LOGBEAM_SCRIPT_URL: "https://cdn.example.com/lb/script.js", LOGBEAM_APP_URL: "https://app.example.com" };

describe("installSiteProps", () => {
  it("builds the tag, add-ons and guides from the same environment", () => {
    const p = installSiteProps(site, null, env);
    expect(p.snippet).toBe('<script defer src="https://cdn.example.com/lb/script.js" data-key="lb_live_abc"></script>');
    expect(p.addonSrc).toEqual({ vitals: "https://cdn.example.com/lb/vitals.js", scroll: "https://cdn.example.com/lb/scroll.js" });
    expect(p.docsUrl).toBe("https://app.example.com/docs");
    expect(p.modeLabel).toBe("Private mode, no cookies");
  });
  it("names product mode and keeps it in the tag", () => {
    const p = installSiteProps({ ...site, mode: "product" }, null, env);
    expect(p.modeLabel).toBe("Product mode");
    expect(p.snippet).toContain('data-mode="product"');
  });
});
