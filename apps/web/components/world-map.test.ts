import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { mapLabel } from "./breakdown-card";
import { Globe } from "./globe";
import { globeLabel } from "./realtime/live-globe";
import { WorldMap } from "./world-map";

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("WorldMap", () => {
  const values = [
    { country: "US", value: 1200 },
    { country: "DE", value: 300 },
    { country: "SG", value: 4 },
  ];

  it("is one labelled image with a tooltip per country that has visitors", () => {
    const html = render(createElement(WorldMap, { values, label: "Visitors by country" }));
    expect(html.match(/role="img"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Visitors by country"');
    expect(html).toContain("<title>United States: 1,200 visitors</title>");
    expect(html).toContain("<title>Germany: 300 visitors</title>");
    expect(html).toContain("<title>Singapore: 4 visitors</title>");
    expect(html).toContain("var(--accent)");
    expect(html).not.toContain("var(--tone-");
  });

  it("links each country when asked, for filtering", () => {
    const html = render(createElement(WorldMap, { values, label: "Map", href: (c: string) => `/r?country=${c}` }));
    expect(html).toContain('href="/r?country=US"');
    expect(html).toContain('aria-label="Germany: 300 visitors"');
  });

  it("draws a pin only for a country it can place, and a key only when asked", () => {
    expect(render(createElement(WorldMap, { label: "Map", pin: "FR" }))).toContain("animate-ping");
    expect(render(createElement(WorldMap, { label: "Map", pin: "ZZ" }))).not.toContain("animate-ping");
    expect(render(createElement(WorldMap, { values, label: "Map", legend: true }))).toContain("Fewer");
    expect(render(createElement(WorldMap, { values, label: "Map" }))).not.toContain("Fewer");
  });
});

describe("map and globe labels", () => {
  it("names the top countries", () => {
    expect(
      mapLabel([
        { key: "US", visitors: 9, pageviews: 9 },
        { key: "DE", visitors: 5, pageviews: 5 },
        { key: "IN", visitors: 2, pageviews: 2 },
        { key: "FR", visitors: 1, pageviews: 1 },
      ]),
    ).toBe("World map of visitors by country. Most visitors from United States, Germany and India.");
    expect(mapLabel([])).toBe("World map of visitors by country");
    expect(globeLabel([])).toContain("Nobody is on the site right now");
    expect(
      globeLabel([
        { country: "US", visitors: 3 },
        { country: "DE", visitors: 2 },
        { country: "IN", visitors: 1 },
        { country: "BR", visitors: 1 },
      ]),
    ).toBe("Globe of active visitors by country: United States 3, Germany 2, India 1, and 1 more country.");
  });
});

describe("Globe (server render)", () => {
  it("is a focusable, labelled canvas that says how to turn it", () => {
    const html = render(createElement(Globe, { pins: [{ country: "US", weight: 1 }], label: "Sample globe." }));
    expect(html).toMatch(/^<canvas /);
    expect(html).toContain('role="img"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain("Sample globe. Drag or use the arrow keys to turn it.");
  });
});
