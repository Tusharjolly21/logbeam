#!/usr/bin/env node
/**
 * Writes every logo file from lib/brand/brand.ts, the one definition of the logo:
 *
 *   pnpm --filter @logbeam/web brand
 *
 * Run it after changing brand.ts and commit what it writes. lib/brand/brand.test.ts fails when a
 * committed file no longer matches, so the logo cannot drift between the header, the icons, the
 * emails and the README. PNGs are drawn with resvg, which gives the same pixels on every machine.
 */
import { Resvg } from "@resvg/resvg-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND_COLORS, faviconSvg, lockupSvg, markSvg, shareImageSvg, tileSvg } from "../lib/brand/brand.ts";
import { BRAND_FILES, icoFile } from "../lib/brand/files.ts";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(web, "..", "..");

/** A square or wide PNG of an SVG, `width` pixels across. */
const png = (svg, width) => Buffer.from(new Resvg(svg, { fitTo: { mode: "width", value: width }, font: { loadSystemFonts: false } }).render().asPng());

function write(root, path, data) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log(`wrote ${join(root === web ? "apps/web" : ".", path)}`);
}

// The app (Next.js picks up app/icon.svg, app/favicon.ico and app/apple-icon.png; share images are app/**/opengraph-image.tsx).
const smallTile = tileSvg(BRAND_FILES.smallTile);
write(web, "app/icon.svg", faviconSvg());
write(web, "app/favicon.ico", icoFile([16, 32, 48].map((size) => ({ size, png: png(smallTile, size) }))));
write(web, "app/apple-icon.png", png(tileSvg(BRAND_FILES.appleTile), 180));
write(web, "public/icons/icon-192.png", png(tileSvg(), 192));
write(web, "public/icons/icon-512.png", png(tileSvg(), 512));
write(web, "public/icons/icon-maskable-512.png", png(tileSvg(BRAND_FILES.maskableTile), 512));
write(web, BRAND_FILES.emailMark.file, png(markSvg(), BRAND_FILES.emailMark.width * 3));
const { emailMarkDark } = BRAND_FILES;
write(web, emailMarkDark.file, png(markSvg({ fill: BRAND_COLORS.white, outline: emailMarkDark.outline }), emailMarkDark.width * 3));

// Source files for the README and anyone who needs the logo.
write(repo, "docs/brand/logbeam-mark.svg", markSvg({ title: "LogBeam" }));
write(repo, "docs/brand/logbeam-mark-white.svg", markSvg({ fill: BRAND_COLORS.white, title: "LogBeam" }));
write(repo, "docs/brand/logbeam-lockup.svg", lockupSvg());
write(repo, "docs/brand/logbeam-lockup-white.svg", lockupSvg({ fill: BRAND_COLORS.white }));
write(repo, "docs/brand/logbeam-app-icon.svg", tileSvg());
write(repo, "docs/brand/logbeam-share-image.png", png(shareImageSvg(), 1200));
