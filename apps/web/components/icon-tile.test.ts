import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BarList } from "./bar-list";
import { Card } from "./card";
import { IconTile } from "./icon-tile";
import { EyeIcon, FileIcon } from "./icons";
import { Kpi } from "./kpi";
import { TABS } from "./site-tabs";

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const icon = createElement(FileIcon);

describe("IconTile", () => {
  it("is a quiet grey tile without a tone, hidden from screen readers", () => {
    const html = render(createElement(IconTile, { children: icon }));
    expect(html).toContain("bg-surface-2");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("style=");
  });

  it("tints the icon and tile with the tone", () => {
    const html = render(createElement(IconTile, { tone: "teal", children: icon }));
    expect(html).toContain("color:var(--tone-teal)");
    expect(html).toContain("color-mix(in srgb, var(--tone-teal) 11%");
    expect(html).not.toContain("bg-surface-2");
  });

  it("uses the accent colour for the accent tone", () => {
    expect(render(createElement(IconTile, { tone: "accent", children: icon }))).toContain("color:var(--accent)");
  });
});

describe("Card", () => {
  it("puts the icon tile inside the heading, before the title", () => {
    const html = render(createElement(Card, { title: "Top pages", icon, tone: "blue", children: "body" }));
    expect(html).toMatch(/<h2[^>]*><span[^>]*aria-hidden="true"[^>]*><svg[\s\S]*<\/span>Top pages<\/h2>/);
  });

  it("has no tile when no icon is given", () => {
    const html = render(createElement(Card, { title: "Top pages", children: "body" }));
    expect(html).toMatch(/<h2[^>]*>Top pages<\/h2>/);
  });
});

describe("Kpi", () => {
  it("shows the icon before the label", () => {
    const html = render(createElement(Kpi, { label: "Pageviews", icon: createElement(EyeIcon), value: "12", change: null }));
    expect(html).toMatch(/<svg[\s\S]*<\/svg>Pageviews/);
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

describe("site tabs", () => {
  it("gives every section its own icon", () => {
    expect(new Set(TABS.map((t) => t.icon)).size).toBe(TABS.length);
  });
});
