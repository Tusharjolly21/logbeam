import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BRAND_COLORS, LOCKUP, MARK, WORDMARK, faviconSvg, lockupSize, lockupSvg, markBox, markSvg, shareImageSvg, tileSvg } from "./brand";
import { BRAND_FILES, MANIFEST_ICONS, emailLogo, icoFile } from "./files";

const web = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const repo = (p: string) => web(`../../${p}`);
const text = (path: string) => readFileSync(path, "utf8");

/** Width and height from a PNG's IHDR chunk. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  expect([...bytes.subarray(1, 4)].map((c) => String.fromCharCode(c)).join("")).toBe("PNG");
  return { width: v.getUint32(16), height: v.getUint32(20) };
}

/** The path as commands with their numbers, e.g. ["A", [48, 48, 0, 0, 1, 70.4, 5.55]]. */
type Command = [string, number[]];

function commands(): Command[] {
  return [...MARK.path.matchAll(/([A-Za-z])([^A-Za-z]*)/g)].map(([, c, args]) => [c!, (args!.match(/-?\d*\.?\d+/g) ?? []).map(Number)]);
}

/** Every point the pen moves to, with the command that moved it there (and the arc's radius). */
function endpoints(): { cmd: string; x: number; y: number; r?: number }[] {
  const out: { cmd: string; x: number; y: number; r?: number }[] = [];
  let y = 0;
  for (const [c, n] of commands()) {
    if (c === "M") out.push({ cmd: c, x: n[0]!, y: (y = n[1]!) });
    if (c === "C") out.push({ cmd: c, x: n[4]!, y: (y = n[5]!) });
    if (c === "A") out.push({ cmd: c, x: n[5]!, y: (y = n[6]!), r: n[0]! });
    if (c === "H") out.push({ cmd: c, x: n[0]!, y });
  }
  return out;
}

describe("the mark", () => {
  it("is drawn with absolute moves, arcs, curves and one horizontal line only", () => {
    expect(new Set(commands().map(([c]) => c))).toEqual(new Set(["M", "A", "C", "H", "Z"]));
    expect(commands().filter(([c]) => c === "H")).toHaveLength(1);
  });

  it("is three bands: a cap, a middle band and the foot", () => {
    expect(MARK.path.split("Z").filter(Boolean)).toHaveLength(3);
  });

  it("stays inside its box and reaches its right edge with the longest tail", () => {
    const pts = endpoints();
    for (const { x, y } of pts) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(MARK.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(MARK.height);
    }
    expect(Math.max(...pts.map((p) => p.x))).toBe(MARK.width);
  });

  it("rests on the baseline: the sun's foot runs from x 0 to twice its radius", () => {
    expect(MARK.baseline).toBe(MARK.height);
    expect(MARK.sunRadius).toBe(MARK.height);
    expect(MARK.path).toContain(`${2 * MARK.sunRadius} ${MARK.baseline}H0`);
  });

  it("puts every point of the sun's outline on one circle", () => {
    const sunArcs = endpoints().filter((p) => p.r === MARK.sunRadius);
    expect(sunArcs.length).toBeGreaterThanOrEqual(5);
    for (const { x, y } of sunArcs) {
      expect(Math.hypot(x - MARK.sunRadius, y - MARK.baseline)).toBeCloseTo(MARK.sunRadius, 1);
    }
  });

  it("cuts two beams of the same width", () => {
    const beamRadii = [...new Set(endpoints().filter((p) => p.r !== undefined && p.r !== MARK.sunRadius).map((p) => p.r!))].sort();
    expect(beamRadii).toHaveLength(2);
    expect(beamRadii[1]! - beamRadii[0]!).toBeCloseTo(4.6, 5);
  });
});

describe("the lockup", () => {
  it("is as wide as the mark, the gap and the scaled wordmark", () => {
    const k = LOCKUP.capHeight / WORDMARK.capHeight;
    expect(lockupSize().width).toBe(Math.ceil(MARK.width + LOCKUP.gap + (WORDMARK.inkRight - WORDMARK.inkLeft) * k));
    expect(lockupSize().width).toBe(361);
  });

  it("is tall enough for the g's tail below the baseline", () => {
    const k = LOCKUP.capHeight / WORDMARK.capHeight;
    expect(lockupSize().height).toBeGreaterThanOrEqual(MARK.baseline + WORDMARK.descent * k);
    expect(lockupSize().height).toBe(61);
  });

  it("has an accessible name and a background only when asked", () => {
    expect(lockupSvg()).toContain("<title>LogBeam</title>");
    expect(lockupSvg()).not.toContain("<rect");
    expect(lockupSvg({ background: { color: BRAND_COLORS.night, padding: 10 } })).toContain(`fill="${BRAND_COLORS.night}"`);
  });
});

describe("markSvg with an outline", () => {
  const svg = markSvg({ fill: "#fff", outline: { color: "#000", width: 3 } });

  it("grows the box by the outline on every side, so the line is never cut off", () => {
    expect(svg).toContain(`viewBox="-3 -3 ${MARK.width + 6} ${MARK.height + 6}"`);
    expect(markBox({ width: 3 })).toEqual({ width: MARK.width + 6, height: MARK.height + 6 });
  });

  it("paints a stroke twice the outline under the fill, so only its outer half shows", () => {
    expect(svg).toContain('fill="#fff" stroke="#000" stroke-width="6" stroke-linejoin="round" paint-order="stroke"');
  });

  it("leaves the plain mark exactly as it was", () => {
    expect(markSvg()).toBe(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARK.width} ${MARK.height}"><path fill="${BRAND_COLORS.ink}" d="${MARK.path}"/></svg>\n`);
    expect(markBox()).toEqual({ width: MARK.width, height: MARK.height });
  });
});

describe("the favicon", () => {
  it("is ink on light tab bars and white on dark ones", () => {
    expect(faviconSvg()).toContain(`path{fill:${BRAND_COLORS.ink}}`);
    expect(faviconSvg()).toContain(`@media (prefers-color-scheme:dark){path{fill:${BRAND_COLORS.white}}}`);
  });
});

describe("committed logo files", () => {
  it.each([
    ["app/icon.svg", faviconSvg()],
    ["docs/brand/logbeam-mark.svg", markSvg({ title: "LogBeam" })],
    ["docs/brand/logbeam-mark-white.svg", markSvg({ fill: BRAND_COLORS.white, title: "LogBeam" })],
    ["docs/brand/logbeam-lockup.svg", lockupSvg()],
    ["docs/brand/logbeam-lockup-white.svg", lockupSvg({ fill: BRAND_COLORS.white })],
    ["docs/brand/logbeam-app-icon.svg", tileSvg()],
  ])("%s matches brand.ts (run `pnpm --filter @logbeam/web brand` after changing the logo)", (path, svg) => {
    expect(text(path.startsWith("docs/") ? repo(path) : web(path))).toBe(svg);
  });

  it.each([
    ["app/apple-icon.png", 180, 180],
    ["public/icons/icon-192.png", 192, 192],
    ["public/icons/icon-512.png", 512, 512],
    ["public/icons/icon-maskable-512.png", 512, 512],
    [BRAND_FILES.emailMark.file, BRAND_FILES.emailMark.width * 3, BRAND_FILES.emailMark.height * 3],
    [BRAND_FILES.emailMarkDark.file, BRAND_FILES.emailMarkDark.width * 3, BRAND_FILES.emailMarkDark.height * 3],
  ])("%s is %i x %i", (path, width, height) => {
    expect(pngSize(readFileSync(web(path)))).toEqual({ width, height });
  });

  it("has every icon the manifest lists", () => {
    for (const icon of MANIFEST_ICONS) {
      const [w, h] = icon.sizes.split("x").map(Number);
      expect(pngSize(readFileSync(web(`public${icon.src}`)))).toEqual({ width: w, height: h });
    }
  });

  it("has a favicon.ico with 16, 32 and 48 pixel PNGs", () => {
    const ico = readFileSync(web("app/favicon.ico"));
    const v = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);
    expect(v.getUint16(2, true)).toBe(1);
    const sizes = Array.from({ length: v.getUint16(4, true) }, (_, i) => {
      const e = 6 + 16 * i;
      const png = ico.subarray(v.getUint32(e + 12, true), v.getUint32(e + 12, true) + v.getUint32(e + 8, true));
      expect(pngSize(png).width).toBe(v.getUint8(e));
      return v.getUint8(e);
    });
    expect(sizes).toEqual([16, 32, 48]);
  });

  it("draws the share image at the size its SVG says", () => {
    expect(shareImageSvg()).toContain('viewBox="0 0 1200 630"');
  });
});

describe("icoFile", () => {
  const png = new Uint8Array([1, 2, 3]);

  it("writes a header, one entry per image and the images", () => {
    const ico = icoFile([{ size: 16, png }, { size: 256, png }]);
    const v = new DataView(ico.buffer);
    expect([v.getUint16(0, true), v.getUint16(2, true), v.getUint16(4, true)]).toEqual([0, 1, 2]);
    expect(v.getUint8(6)).toBe(16);
    expect(v.getUint8(22)).toBe(0); // 256 is written as 0
    expect(v.getUint32(6 + 12, true)).toBe(38);
    expect(v.getUint32(22 + 12, true)).toBe(41);
    expect([...ico.subarray(38)]).toEqual([1, 2, 3, 1, 2, 3]);
  });

  it("refuses no images and impossible sizes", () => {
    expect(() => icoFile([])).toThrow();
    expect(() => icoFile([{ size: 300, png }])).toThrow();
  });
});

describe("emailLogo", () => {
  it("points at the email mark on the app, with its display size", () => {
    expect(emailLogo("https://app.logbeam.io/")).toEqual({
      url: "https://app.logbeam.io/brand/email-mark.png",
      width: 35,
      height: 16,
      dark: { url: "https://app.logbeam.io/brand/email-mark-dark.png", width: 37, height: 18 },
    });
  });

  it("draws the white mark at the ink mark's scale, so swapping them keeps the mark's size", () => {
    const { emailMark: ink, emailMarkDark: dark } = BRAND_FILES;
    const box = markBox(dark.outline);
    expect(dark.width / box.width).toBeCloseTo(ink.width / MARK.width, 2);
    expect(Math.abs(dark.height - box.height * (ink.height / MARK.height))).toBeLessThan(0.5);
  });

  it("outlines the white mark in pure black, which mix-blend-mode: difference turns invisible", () => {
    expect(BRAND_FILES.emailMarkDark.outline.color).toBe("#000000");
  });
});
