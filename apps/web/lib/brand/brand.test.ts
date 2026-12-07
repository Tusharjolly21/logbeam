import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BRAND_COLORS, LOCKUP, MARK, WORDMARK, faviconSvg, lockupSize, lockupSvg, markSvg, shareImageSvg, tileSvg } from "./brand";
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

/** The corners of each bar, from MARK.path ("M x y H x L x y H x Z" twice). */
type Point = [number, number];
type Bar = [Point, Point, Point, Point];

function bars(): Bar[] {
  return MARK.path
    .split("Z")
    .filter(Boolean)
    .map((d) => {
      const [x0, y0, x1, x2, y2, x3] = d.match(/\d+/g)!.map(Number);
      return [[x0, y0], [x1, y0], [x2, y2], [x3, y2]] as Bar;
    });
}

describe("the mark", () => {
  it("is two parallelograms with 45-degree sides, same width, filling the 112 x 60 box", () => {
    const [a, b] = bars();
    for (const bar of [a!, b!]) {
      const [tl, tr, br, bl] = bar;
      expect(tr[0] - tl[0]).toBe(40); // top edge
      expect(br[0] - bl[0]).toBe(40); // bottom edge
      expect(tl[0] - bl[0]).toBe(bl[1] - tl[1]); // left side at 45 degrees
      expect(tr[0] - br[0]).toBe(br[1] - tr[1]); // right side at 45 degrees
    }
    const xs = [...a!, ...b!].map(([x]) => x);
    const ys = [...a!, ...b!].map(([, y]) => y);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([0, MARK.width, 0, MARK.height]);
  });

  it("puts bar 1's foot on the baseline and keeps the bars 12 apart", () => {
    const [a, b] = bars();
    expect(a![2]![1]).toBe(MARK.baseline);
    // Bar 2's left side, against bar 1's right side at the same height (y of bar 2's top).
    const y = b![0]![1];
    const bar1RightAtY = a![1]![0] - y;
    expect(b![0]![0] - bar1RightAtY).toBe(12);
  });
});

describe("the lockup", () => {
  it("is as wide as the mark, the gap and the scaled wordmark", () => {
    const k = LOCKUP.capHeight / WORDMARK.capHeight;
    expect(lockupSize()).toEqual({ width: Math.ceil(MARK.width + LOCKUP.gap + (WORDMARK.inkRight - WORDMARK.inkLeft) * k), height: MARK.height });
    expect(lockupSize().width).toBe(358);
  });

  it("keeps the g's tail inside the mark's height", () => {
    const k = LOCKUP.capHeight / WORDMARK.capHeight;
    expect(MARK.baseline + WORDMARK.descent * k).toBeLessThanOrEqual(MARK.height);
  });

  it("has an accessible name and a background only when asked", () => {
    expect(lockupSvg()).toContain("<title>LogBeam</title>");
    expect(lockupSvg()).not.toContain("<rect");
    expect(lockupSvg({ background: { color: BRAND_COLORS.night, padding: 10 } })).toContain(`fill="${BRAND_COLORS.night}"`);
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
    ["app/opengraph-image.png", 1200, 630],
    ["public/icons/icon-192.png", 192, 192],
    ["public/icons/icon-512.png", 512, 512],
    ["public/icons/icon-maskable-512.png", 512, 512],
    [BRAND_FILES.emailMark.file, BRAND_FILES.emailMark.width * 3, BRAND_FILES.emailMark.height * 3],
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
    expect(emailLogo("https://app.logbeam.io/")).toEqual({ url: "https://app.logbeam.io/brand/email-mark.png", width: 32, height: 17 });
  });
});
