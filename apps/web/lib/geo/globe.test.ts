import { describe, expect, it } from "vitest";
import { MAX_TILT, placePins, prepareDots, projectDots, startView, turn } from "./globe";
import { landDots } from "./world";

describe("placePins", () => {
  it("merges, drops unknown countries and empty weights, and scales to the heaviest", () => {
    const pins = placePins([
      { country: "us", weight: 2 },
      { country: "US", weight: 2 },
      { country: "DE", weight: 1 },
      { country: "ZZ", weight: 9 },
      { country: "FR", weight: 0 },
    ]);
    expect(pins.map((p) => [p.country, p.weight])).toEqual([
      ["US", 1],
      ["DE", 0.25],
    ]);
    expect(pins[0]!.lon).toBeLessThan(-60);
  });

  it("is empty for nothing", () => {
    expect(placePins([])).toEqual([]);
  });
});

describe("startView", () => {
  it("faces the heaviest pin, or the fallback when there is none", () => {
    const [top] = placePins([{ country: "IN", weight: 3 }]);
    expect(startView([top!]).lon).toBe(top!.lon);
    expect(startView([], { lon: 1, lat: 2 })).toEqual({ lon: 1, lat: 2 });
  });
});

describe("turn", () => {
  it("wraps longitude and stops latitude at the tilt limit", () => {
    expect(turn({ lon: 170, lat: 0 }, 20, 0).lon).toBe(-170);
    expect(turn({ lon: -170, lat: 0 }, -20, 0).lon).toBe(170);
    expect(turn({ lon: 0, lat: 50 }, 0, 40).lat).toBe(MAX_TILT);
    expect(turn({ lon: 0, lat: -50 }, 0, -40).lat).toBe(-MAX_TILT);
  });
});

describe("projectDots", () => {
  const dots = prepareDots();

  it("is prepared once for the map's own dots", () => {
    expect(prepareDots()).toBe(dots);
    expect(dots.count).toBe(landDots().length);
  });

  it("keeps only the near side, inside the disc", () => {
    const out = new Float64Array(dots.count * 4);
    const n = projectDots(out, dots, { lon: 0, lat: 20 }, 100);
    expect(n).toBeGreaterThan(500);
    expect(n).toBeLessThan(dots.count);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [out[i * 4]!, out[i * 4 + 1]!, out[i * 4 + 2]!];
      expect(z).toBeGreaterThan(0);
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(100.0001);
    }
    // Facing Europe and Africa, Germany is drawn and Australia is not.
    const seen = new Set(Array.from({ length: n }, (_, i) => dots.country[out[i * 4 + 3]!]));
    expect(seen.has("DE")).toBe(true);
    expect(seen.has("AU")).toBe(false);
  });
});
