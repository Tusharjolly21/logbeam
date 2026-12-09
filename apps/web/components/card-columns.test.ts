import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { balanceColumns, CardColumns, type ColumnCard } from "./card-columns";

const card = (key: string, weight = 1, wide = false): ColumnCard => ({ key, weight, wide, node: createElement("section", null, key) });
const names = (cards: { key: string }[]) => cards.map((c) => c.key);

describe("balanceColumns", () => {
  it("deals left, right, left when cards are alike", () => {
    const [l, r] = balanceColumns(["Pages", "Sources", "Devices", "Countries"].map((k) => card(k)));
    expect(names(l)).toEqual(["Pages", "Devices"]);
    expect(names(r)).toEqual(["Sources", "Countries"]);
  });

  it("puts each card in the shorter column, so a tall map is not stacked on a tall list", () => {
    // Pages 12, Sources 12, Devices 5, Countries 19 (map), Events 6, Scroll depth 13.
    const [l, r] = balanceColumns([card("Pages", 12), card("Sources", 12), card("Devices", 5), card("Countries", 19), card("Events", 6), card("Scroll", 13)]);
    expect(names(l)).toEqual(["Pages", "Devices", "Events", "Scroll"]);
    expect(names(r)).toEqual(["Sources", "Countries"]);
  });
});

describe("CardColumns", () => {
  it("renders the two columns and stretches the last card of each, so both end on one line", () => {
    const html = renderToStaticMarkup(createElement(CardColumns, { cards: ["Pages", "Sources", "Devices", "Countries"].map((k) => card(k)) }));
    expect(html.match(/\[&amp;&gt;\*:last-child\]:flex-1/g)).toHaveLength(2);
    expect(html).toMatch(/Pages.*Devices.*Sources.*Countries/);
  });

  it("puts a wide card across the full width, below both columns", () => {
    const html = renderToStaticMarkup(createElement(CardColumns, { cards: [card("Pages"), card("Sources"), card("Devices"), card("Countries"), card("Events", 1, true)] }));
    expect(html).toMatch(/Countries<\/section><\/div><\/div><\/div><div class="min-w-0"><section>Events<\/section>/);
  });

  it("leaves out the second column when there is only one card", () => {
    const html = renderToStaticMarkup(createElement(CardColumns, { cards: [card("Pages")] }));
    expect(html.match(/last-child/g)).toHaveLength(1);
  });
});
