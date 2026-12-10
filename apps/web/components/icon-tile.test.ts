import { brandIcon } from "@/lib/icons/brands";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BarList } from "./bar-list";
import { BrandMark } from "./brand-chip";
import { dimensionMark } from "./dimension-mark";
import { Card } from "./card";
import { IconField } from "./icon-field";
import { IconTile } from "./icon-tile";
import { EyeIcon, FileIcon } from "./icons";
import { Kpi } from "./kpi";
import { SectionTitle } from "./section-title";
import { SITE_SECTIONS } from "./shell/nav";
import { WORKSPACE_NAV } from "./shell/workspace-nav";

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const icon = createElement(FileIcon);

describe("IconTile", () => {
  it("is a quiet monochrome tile, hidden from screen readers", () => {
    const html = render(createElement(IconTile, { children: icon }));
    expect(html).toContain("icon-tile");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("style=");
  });

  it("stays monochrome when an older call site passes a tone", () => {
    for (const tone of ["teal", "accent"] as const) {
      const html = render(createElement(IconTile, { tone, children: icon }));
      expect(html).not.toContain("style=");
      expect(html).not.toContain("--tone-");
      expect(html).not.toContain("--accent");
    }
  });
});

describe("Card", () => {
  it("puts the icon tile inside the heading, before the title", () => {
    const html = render(createElement(Card, { title: "Top pages", icon, tone: "blue", children: "body" }));
    expect(html).toMatch(/<h2[^>]*><span[^>]*aria-hidden="true"[^>]*><svg[\s\S]*<\/span><span[^>]*>Top pages<\/span><\/h2>/);
  });

  it("has no tile when no icon is given", () => {
    const html = render(createElement(Card, { title: "Top pages", children: "body" }));
    expect(html).toMatch(/<h2[^>]*>Top pages<\/h2>/);
  });
});

describe("Kpi", () => {
  it("shows the icon before the label", () => {
    const html = render(createElement(Kpi, { label: "Pageviews", icon: createElement(EyeIcon), value: "12", change: null }));
    expect(html).toMatch(/<svg[\s\S]*<\/svg><span[^>]*>Pageviews<\/span>/);
  });
});

describe("BarList", () => {
  const rows = [{ key: "/", visitors: 10, count: 20 }];

  it("labels every column, with icons where given", () => {
    const html = render(createElement(BarList, { rows, keyLabel: "Page", emptyLabel: "(none)", keyIcon: icon, countIcon: createElement(EyeIcon) }));
    const heads = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1]!);
    expect(heads).toHaveLength(3);
    for (const h of heads) expect(h).toContain("<svg");
    expect(heads.map((h) => h.replace(/<[^>]+>/g, ""))).toEqual(["Page", "Visitors", "Views"]);
  });

  it("still reads the same without icons", () => {
    const html = render(createElement(BarList, { rows, keyLabel: "Page", emptyLabel: "(none)" }));
    const text = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));
    expect(text).toEqual(["Page", "Visitors", "Views"]);
  });
});

describe("site sidebar", () => {
  it("gives every page its own icon", () => {
    expect(new Set(SITE_SECTIONS.map((t) => t.icon)).size).toBe(SITE_SECTIONS.length);
  });
});

describe("SectionTitle", () => {
  it("leads the heading with the icon tile and keeps the id for aria-labelledby", () => {
    const html = render(createElement(SectionTitle, { icon, id: "x-title", as: "h3", children: "Tokens" }));
    expect(html).toMatch(/^<h3 id="x-title"[^>]*><span[^>]*aria-hidden="true"[^>]*><svg[\s\S]*<span[^>]*>Tokens<\/span><\/h3>$/);
  });
});

describe("BrandMark", () => {
  it("draws a bundled logo", () => {
    expect(render(createElement(BrandMark, { id: "stripe" }))).toContain('data-brand="stripe"');
  });

  it("draws the company's own logo for payment providers, never a stand-in icon or a letter", () => {
    const dodo = render(createElement(BrandMark, { id: "dodo", size: 16 }));
    expect(dodo).toContain('data-brand="dodo"');
    expect(dodo).toMatch(/<img[^>]+src="\/logos\/dodo\.svg\?v=[0-9a-f]{8}"/);
    expect(dodo).not.toContain(">D</span>");
    const polar = render(createElement(BrandMark, { id: "polar", size: 16 }));
    expect(polar).toContain('data-brand="polar"');
    expect(polar).toContain(`d="${brandIcon("polar").path}"`);
  });
});

describe("IconField", () => {
  it("puts a hidden icon before the input and leaves the input as it is", () => {
    const html = render(createElement(IconField, { icon, children: createElement("input", { name: "email", className: "field" }) }));
    expect(html).toMatch(/<span aria-hidden="true"[^>]*><svg[\s\S]*<\/span><input class="field" name="email"\/>/);
  });
});

describe("workspace sidebar", () => {
  it("gives every workspace page its own icon", () => {
    const items = WORKSPACE_NAV.flatMap((g) => g.items);
    expect(new Set(items.map((t) => t.icon)).size).toBe(items.length);
  });
});

describe("dimensionMark", () => {
  it("shows a globe for direct traffic, and nothing for an empty page", () => {
    expect(render(createElement("span", null, dimensionMark("source", "", { remote: false })))).toContain("<svg");
    expect(dimensionMark("page", "", { remote: false })).toBeNull();
  });
});
