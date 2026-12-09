import { describe, expect, it } from "vitest";
import { countryCenter } from "../geo/world";
import { dottedGlobeDataUrl, dottedGlobeSvg, pinPosition, viewForPins } from "./globe-svg";

const colors = { land: "#888", accent: "#0a84ff", edge: "#333" };

describe("dotted globe for share images", () => {
  it("draws the near side's land, lit countries and pins in a square SVG", () => {
    const svg = dottedGlobeSvg({ radius: 100, pins: [{ country: "US", weight: 10 }], colors, view: { lon: -98, lat: 20 } });
    expect(svg).toMatch(/^<svg [^>]*width="216" height="216"/);
    const dots = svg.match(/<circle /g)?.length ?? 0;
    expect(dots).toBeGreaterThan(500);
    expect(dots).toBeLessThan(3844);
    expect(svg).toContain('fill="#0a84ff"');
  });
  it("leaves out pins on the far side", () => {
    const facingAsia = dottedGlobeSvg({ radius: 100, pins: [{ country: "US", weight: 10 }], colors, view: { lon: 100, lat: 20 } });
    expect(facingAsia).not.toMatch(/stroke="#0a84ff"/);
    expect(pinPosition("US", { lon: 100, lat: 20 }, 100)).toBeNull();
    expect(pinPosition("ZZ", { lon: 0, lat: 0 }, 100)).toBeNull();
  });
  it("puts a pin facing the viewer at the middle", () => {
    const [lon, lat] = countryCenter("US")!;
    const at = pinPosition("US", { lon, lat }, 100)!;
    expect(at.x).toBeCloseTo(108, 0);
    expect(at.y).toBeCloseTo(108, 0);
  });
  it("faces the weighted middle of the pins, across the date line too", () => {
    expect(viewForPins([]).lon).toBe(10);
    expect(Math.abs(viewForPins([{ country: "NZ", weight: 1 }, { country: "US", weight: 0.0001 }]).lon)).toBeGreaterThan(150);
    const v = viewForPins([{ country: "US", weight: 1 }, { country: "DE", weight: 1 }]);
    expect(v.lon).toBeGreaterThan(-80);
    expect(v.lon).toBeLessThan(0);
  });
  it("encodes the SVG as a data URL", () => {
    expect(dottedGlobeDataUrl({ radius: 20, pins: [], colors })).toMatch(/^data:image\/svg\+xml;base64,/);
  });
});
