import { describe, expect, it } from "vitest";
import { dotMapLayers, dotsPath, pinPoint } from "./dot-map";
import { landDots } from "./world";

const dotsIn = (d: string) => (d.match(/h0/g) ?? []).length;

describe("dotMapLayers", () => {
  it("draws every land dot exactly once, split between the base and the countries", () => {
    const { base, countries } = dotMapLayers([
      { country: "us", value: 100 },
      { country: "DE", value: 10 },
    ]);
    const total = dotsIn(base) + countries.reduce((n, c) => n + dotsIn(c.d), 0);
    expect(total).toBe(landDots().length);
    expect(countries.map((c) => [c.country, c.level])).toEqual([
      ["DE", 2],
      ["US", 4],
    ]);
  });

  it("gives a country too small for the grid one dot at its centre", () => {
    const { countries } = dotMapLayers([{ country: "SG", value: 3 }]);
    expect(countries).toEqual([expect.objectContaining({ country: "SG", small: true, value: 3 })]);
    expect(dotsIn(countries[0]!.d)).toBe(1);
  });

  it("leaves out countries it cannot place and everything without a value", () => {
    const { base, countries } = dotMapLayers([
      { country: "ZZ", value: 5 },
      { country: "FR", value: 0 },
    ]);
    expect(countries).toEqual([]);
    expect(dotsIn(base)).toBe(landDots().length);
  });
});

describe("dotsPath", () => {
  it("starts absolute and moves relative after that", () => {
    expect(dotsPath([{ x: 1, y: 2 }, { x: 3, y: 2 }, { x: 1.04, y: 4 }])).toBe("M1 2h0m2 0h0m-2 2h0");
    expect(dotsPath([])).toBe("");
  });

  it("keeps the whole map small", () => {
    expect(dotMapLayers([]).base.length).toBeLessThan(30_000);
  });
});

describe("pinPoint", () => {
  it("places known countries on the map and not unknown ones", () => {
    const p = pinPoint("DE")!;
    expect(p.x).toBeGreaterThan(180);
    expect(p.y).toBeGreaterThan(20);
    expect(pinPoint("ZZ")).toBeNull();
  });
});
