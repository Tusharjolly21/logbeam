import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MiniGlobe } from "./add-site-mark";

describe("MiniGlobe", () => {
  it("draws with at most three decimals, so the server's and the browser's first render match", () => {
    for (const size of [40, 48, 96]) {
      const html = renderToStaticMarkup(createElement(MiniGlobe, { size }));
      expect(html).toContain("<circle");
      const numbers = [...html.matchAll(/(?:cx|cy|r|opacity)="([^"]+)"|translate\(([^ ]+) ([^)]+)\)/g)].flatMap((m) => m.slice(1).filter(Boolean));
      expect(numbers.length).toBeGreaterThan(20);
      for (const n of numbers) expect(n, n).toMatch(/^-?\d+(\.\d{1,3})?$/);
    }
  });
});
