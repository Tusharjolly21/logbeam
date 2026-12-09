import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { brandIcon } from "@/lib/icons/brands";
import { LiveSiteMark } from "./live-site-mark";

const render = (domain: string) => renderToStaticMarkup(createElement(LiveSiteMark, { domain }));

describe("LiveSiteMark", () => {
  it("shows the dotted globe until the field holds a domain", () => {
    for (const typed of ["", "git", "https://", "not a domain"]) {
      const html = render(typed);
      expect(html.match(/<circle/g)!.length).toBeGreaterThan(20);
      expect(html).not.toContain("<img");
    }
  });

  it("shows a bundled logo for a known site, drawn inline", () => {
    const html = render("https://www.github.com/acme");
    expect(html).toContain(`d="${brandIcon("github").path}"`);
    expect(html).not.toContain("<img");
  });

  it("asks this server for the favicon of any other domain", () => {
    const html = render("acme.dev");
    expect(html).toContain('src="/api/icons/site/acme.dev"');
  });

  it("never draws a letter tile", () => {
    for (const d of ["", "acme.dev", "github.com"]) expect(render(d).replace(/<[^>]+>/g, "").trim()).toBe("");
  });
});
