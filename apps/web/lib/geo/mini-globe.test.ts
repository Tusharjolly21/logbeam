import { describe, expect, it } from "vitest";
import { miniGlobe } from "./mini-globe";

describe("miniGlobe", () => {
  const view = { lon: -70, lat: 12 };

  it("keeps only the near side, inside the disc", () => {
    const dots = miniGlobe(view, 20);
    expect(dots.length).toBeGreaterThan(50);
    for (const d of dots) {
      expect(d.z).toBeGreaterThan(0);
      expect(d.z).toBeLessThanOrEqual(1);
      expect(Math.hypot(d.x, d.y)).toBeLessThanOrEqual(20 + 1e-9);
    }
  });

  it("thins the grid with the stride, so the land stays dotted at icon size", () => {
    const fine = miniGlobe(view, 20, 1).length;
    const coarse = miniGlobe(view, 20, 3).length;
    expect(coarse).toBeLessThan(fine / 6);
    expect(coarse).toBeGreaterThan(fine / 12);
  });

  it("faces the view: the Americas are in front when looking at them", () => {
    const countries = new Set(miniGlobe(view, 20).map((d) => d.country));
    expect(countries.has("BR")).toBe(true);
    expect(countries.has("JP")).toBe(false);
  });
});
