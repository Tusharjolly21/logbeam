import { describe, expect, it } from "vitest";
import { countryCenter, flat, flatHeight, landDots, orthographic, shadeLevels } from "./world";

describe("landDots", () => {
  const dots = landDots();

  it("decodes a few thousand dots, each with a country code", () => {
    expect(dots.length).toBeGreaterThan(3000);
    for (const d of dots) {
      expect(d.country).toMatch(/^[A-Z]{2}$/);
      expect(d.lon).toBeGreaterThanOrEqual(-180);
      expect(d.lon).toBeLessThanOrEqual(180);
      expect(d.lat).toBeLessThanOrEqual(84);
      expect(d.lat).toBeGreaterThanOrEqual(-58);
    }
  });

  it("puts dots where the countries are", () => {
    const inBox = (country: string, [w, s, e, n]: number[]) =>
      dots.filter((d) => d.country === country).every((d) => d.lon >= w! && d.lon <= e! && d.lat >= s! && d.lat <= n!);
    expect(inBox("DE", [5, 47, 16, 56])).toBe(true);
    expect(inBox("IN", [68, 6, 98, 36])).toBe(true);
    expect(dots.some((d) => d.country === "BR")).toBe(true);
  });

  it("is decoded once", () => {
    expect(landDots()).toBe(dots);
  });
});

describe("countryCenter", () => {
  it("knows big and small countries, in any case", () => {
    const [lon, lat] = countryCenter("us")!;
    expect(lon).toBeCloseTo(-98.7, 0);
    expect(lat).toBeCloseTo(39.9, 0);
    expect(countryCenter("FR")![0]).toBeGreaterThan(0); // mainland France, not French Guiana
    expect(countryCenter("SG")).not.toBeNull();
  });

  it("returns null for an unknown code", () => {
    expect(countryCenter("ZZ")).toBeNull();
    expect(countryCenter("")).toBeNull();
  });
});

describe("flat projection", () => {
  it("maps the corners of the map and keeps degrees square", () => {
    expect(flat(-180, 84, 360)).toEqual({ x: 0, y: 0 });
    expect(flat(0, 0, 360)).toEqual({ x: 180, y: 84 });
    expect(flatHeight(360)).toBe(144);
  });
});

describe("orthographic", () => {
  it("puts the point it faces at the centre, on the near side", () => {
    const p = orthographic(10, 20, 10, 20, 100);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(1);
  });

  it("puts the far side behind the globe and north up", () => {
    expect(orthographic(190, 0, 10, 0, 100).z).toBeCloseTo(-1);
    expect(orthographic(0, 90, 0, 0, 100).y).toBeCloseTo(-100);
    expect(orthographic(90, 0, 0, 0, 100).x).toBeCloseTo(100);
  });
});

describe("shadeLevels", () => {
  it("gives the top country level 4 and every other country at least 1", () => {
    const levels = shadeLevels([
      { country: "us", value: 1000 },
      { country: "DE", value: 250 },
      { country: "FR", value: 1 },
      { country: "IT", value: 0 },
    ]);
    expect(levels.get("US")).toBe(4);
    expect(levels.get("DE")).toBe(2);
    expect(levels.get("FR")).toBe(1);
    expect(levels.has("IT")).toBe(false);
  });

  it("is empty when nothing has a value", () => {
    expect(shadeLevels([]).size).toBe(0);
    expect(shadeLevels([{ country: "US", value: 0 }]).size).toBe(0);
  });
});
