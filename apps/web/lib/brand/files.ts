/**
 * How each logo file is cut from the mark (lib/brand/brand.ts), shared by the generator script,
 * the app and the tests. No imports, like brand.ts, so Node can load it directly.
 */
export const BRAND_FILES = {
  /** favicon.ico (16 to 48 pixels): a bigger mark on the tile, since detail vanishes when small. */
  smallTile: { radius: 0.2, markWidth: 0.8 },
  /** iOS rounds the corners itself, so the tile is square. */
  appleTile: { radius: 0, markWidth: 0.6 },
  /** Android crops maskable icons to a circle of 80% of the side: keep the mark well inside it. */
  maskableTile: { radius: 0, markWidth: 0.5 },
  /** The mark at the top of every email: a PNG (email clients do not show SVG), drawn at 3x. */
  emailMark: { file: "public/brand/email-mark.png", url: "/brand/email-mark.png", width: 32, height: 17 },
} as const;

/** The web app manifest's icons, in public/icons. */
export const MANIFEST_ICONS = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
] as const;

/** The mark at the top of an email (the mailer's `logo`), served by the app at `baseUrl`. */
export function emailLogo(baseUrl: string): { url: string; width: number; height: number } {
  const { url, width, height } = BRAND_FILES.emailMark;
  return { url: `${baseUrl.replace(/\/+$/, "")}${url}`, width, height };
}

/**
 * An .ico holding PNG images, which every current browser reads. Layout: a
 * 6-byte header, a 16-byte entry per image, then the PNGs. All numbers little-endian.
 */
export function icoFile(images: ReadonlyArray<{ size: number; png: Uint8Array }>): Uint8Array {
  if (images.length === 0) throw new Error("An icon needs at least one image");
  const head = 6 + 16 * images.length;
  const total = head + images.reduce((n, i) => n + i.png.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true); // type 1: icon
  view.setUint16(4, images.length, true);
  let offset = head;
  images.forEach(({ size, png }, i) => {
    if (!Number.isInteger(size) || size < 1 || size > 256) throw new Error(`Icon size ${size} is not 1 to 256`);
    const e = 6 + 16 * i;
    view.setUint8(e, size === 256 ? 0 : size); // 0 means 256
    view.setUint8(e + 1, size === 256 ? 0 : size);
    view.setUint16(e + 4, 1, true); // colour planes
    view.setUint16(e + 6, 32, true); // bits per pixel
    view.setUint32(e + 8, png.length, true);
    view.setUint32(e + 12, offset, true);
    out.set(png, offset);
    offset += png.length;
  });
  return out;
}
