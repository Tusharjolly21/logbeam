import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkTile } from "./mark-tile";
import { SiteIcon } from "./site-icon";

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("SiteIcon", () => {
  it("asks this server for the site's favicon", () => {
    const html = render(createElement(SiteIcon, { domain: "shop.example.com" }));
    expect(html).toContain('src="/api/icons/site/shop.example.com"');
    expect(html).toContain('aria-hidden="true"');
  });

  it("draws a globe, never a letter, when icons are off", () => {
    const html = render(createElement(SiteIcon, { domain: "blog.example.org", remote: false }));
    expect(html).toContain('data-fallback="globe"');
    expect(html).toContain("<svg");
    expect(html).not.toMatch(/>[A-Z]<\/span>/);
  });
});

describe("MarkTile", () => {
  it("falls back to a quiet monochrome globe instead of a letter", () => {
    const html = render(createElement(MarkTile, { mark: { tone: "teal" } }));
    expect(html).toContain("<svg");
    expect(html).toContain("icon-tile");
    expect(html).not.toContain("var(--tone-");
    expect(html).not.toMatch(/>[A-Z]<\/span>/);
  });
});
