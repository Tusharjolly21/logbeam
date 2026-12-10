import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { landDots, orthographic } from "../geo/world";
import { globeDotLayers } from "./globe-dots";
import { publicPages } from "../marketing/public-pages";
import { longDate, markBadge } from "./page-images";

const base = { cx: 600, cy: 1030, radius: 720, lon: 5, lat: 5, width: 1200, height: 630 };
const count = (d: string) => (d.match(/h0/g) ?? []).length;

describe("globeDotLayers", () => {
  it("draws only near-side dots that land inside the image", () => {
    const expected = landDots().filter((dot) => {
      const p = orthographic(dot.lon, dot.lat, base.lon, base.lat, base.radius);
      const x = base.cx + p.x;
      const y = base.cy + p.y;
      return p.z > 0 && x >= -8 && y >= -8 && x <= base.width + 8 && y <= base.height + 8;
    }).length;
    expect(expected).toBeGreaterThan(100);
    expect(globeDotLayers(base).reduce((s, l) => s + count(l.d), 0)).toBe(expected);
  });

  it("lights only the asked countries, and the same dots either way", () => {
    const plain = globeDotLayers(base);
    const lit = globeDotLayers({ ...base, lit: new Set(["DE", "GB"]) });
    expect(plain.every((l) => !l.lit)).toBe(true);
    expect(lit.some((l) => l.lit)).toBe(true);
    const total = (ls: typeof plain) => ls.reduce((s, l) => s + count(l.d), 0);
    expect(total(lit)).toBe(total(plain));
  });

  it("makes dots smaller and fainter towards the edge", () => {
    const sizes = [...new Set(globeDotLayers(base).map((l) => `${l.size}:${l.opacity}`))].map((k) => k.split(":").map(Number));
    const sorted = [...sizes].sort((a, b) => a[0]! - b[0]!);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]![1]).toBeGreaterThan(sorted[i - 1]![1]!);
  });

  it("is the same on every call", () => {
    expect(globeDotLayers(base)).toEqual(globeDotLayers(base));
  });
});

describe("longDate", () => {
  it("spells the date out in UTC", () => {
    expect(longDate("2026-12-09")).toBe("December 9, 2026");
  });
});

describe("markBadge", () => {
  it("uses the brand colour, and white for a near-black mark on the dark card", () => {
    expect(markBadge("vue", "Vue")).toMatchObject({ color: "#4fc08d", label: "Vue" });
    expect(markBadge("nextjs", "Next.js")?.color).toBe("#ffffff");
  });

  it("has a logo pill for every product named, payment providers included", () => {
    expect(markBadge("polar", "Polar")).toMatchObject({ color: "#ffffff", label: "Polar" });
    expect(markBadge("dodo", "Dodo Payments")).toMatchObject({ color: "#c6fe1e" });
  });
});

/** The app/ folder a URL path is served from: a literal folder where there is one, else the [param] folder. */
function routeDir(path: string): string {
  let dir = join(__dirname, "..", "..", "app");
  for (const seg of path.split("/").filter(Boolean)) {
    const literal = join(dir, seg);
    if (existsSync(literal)) dir = literal;
    else dir = join(dir, readdirSync(dir).find((d) => /^\[[^.]+\]$/.test(d)) ?? seg);
  }
  return dir;
}

describe("share images", () => {
  // The sign-in page shares the landing image on purpose: nobody links to it.
  const OWN_IMAGE_EXEMPT = new Set(["/login"]);

  it("gives every indexable page its own image, not the landing page's", () => {
    const missing = publicPages()
      .map((p) => p.path)
      .filter((path) => !OWN_IMAGE_EXEMPT.has(path) && !existsSync(join(routeDir(path), "opengraph-image.tsx")));
    expect(missing).toEqual([]);
  });
});
