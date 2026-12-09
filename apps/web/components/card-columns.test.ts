import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardColumns } from "./card-columns";

const card = (name: string) => createElement("section", { key: name }, name);

describe("CardColumns", () => {
  it("deals cards left, right, left so each column stacks on its own", () => {
    const html = renderToStaticMarkup(createElement(CardColumns, null, ["Pages", "Sources", "Devices", "Countries", "Events"].map(card)));
    const columns = html.match(/<div class="flex[^"]*">(.*?)<\/div>/g) ?? [];
    expect(columns).toHaveLength(2);
    expect(columns[0]).toContain("Pages");
    expect(columns[0]).toContain("Devices");
    expect(columns[0]).toContain("Events");
    expect(columns[1]).toContain("Sources");
    expect(columns[1]).toContain("Countries");
  });

  it("skips empty slots, such as a card that only shows once it has data", () => {
    const html = renderToStaticMarkup(createElement(CardColumns, null, card("Pages"), null, card("Sources"), false));
    expect(html.match(/<section>/g)).toHaveLength(2);
    expect(html).toMatch(/Pages.*<\/div><div[^>]*><section>Sources/);
  });
});
