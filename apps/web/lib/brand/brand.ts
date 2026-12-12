/**
 * The LogBeam logo, defined once. Everything that shows the logo is built from here: the React
 * mark in the header and auth pages (components/logo.tsx), and every static file (favicons, app
 * icons, share image, email mark, README lockups), which scripts/generate-brand-assets.mjs writes
 * and brand.test.ts checks against this file so they cannot drift.
 *
 * The mark is "Horizon": a half-sun resting on the horizon, sliced by two curved beams of light into
 * three bands. The top two bands trail off to the right as tapered tails. Its flat foot sits on the
 * text baseline.
 *
 * No imports: the generator script loads this file straight from Node (type stripping).
 */

/**
 * The half-sun in a 104.75 x 48 box. Construction: a circle of radius 48 cut at its middle (the foot runs
 * from x 0 to 96 on y 48), minus two beams 4.6 wide, each a band around a circle of radius 267.79 (edges
 * 265.49 and 270.09) rising to the right. Each tail leaves the sun's outline and narrows to a point on the
 * top edge of the beam below it (cubic Bezier curves). Drawn with arcs and curves only, so it stays
 * exact at any size. Coordinates are rounded to 0.01.
 */
export const MARK = {
  width: 104.75,
  height: 48,
  /** y of the sun's flat foot: put it on the text baseline when the mark sits next to words. */
  baseline: 48,
  /** Radius of the sun. Its centre is (sunRadius, baseline). */
  sunRadius: 48,
  path: "M6.88 23.24A48 48 0 0 1 70.4 5.55C75.16 8.06 85.93 10.94 97.29 6.74A265.49 265.49 0 0 1 6.88 23.24ZM1.47 36.22A48 48 0 0 1 4.44 27.85A270.09 270.09 0 0 0 83.88 16.11A48 48 0 0 1 84.44 16.75C87.08 19.84 96.28 20.28 104.75 16.85A265.49 265.49 0 0 1 1.47 36.22ZM0.54 40.81A270.09 270.09 0 0 0 91.07 26.81A48 48 0 0 1 96 48H0A48 48 0 0 1 0.54 40.81Z",
} as const;

/** Brand colours. Monochrome on purpose: the product's blue stays for the interface. */
export const BRAND_COLORS = {
  /** Mark and wordmark on light backgrounds, and the app icon tile. The app's primary text colour. */
  ink: "#1d1d1f",
  /** Mark and wordmark on dark backgrounds. */
  white: "#ffffff",
  /** Light page behind the light lockup and share image. The app's light page colour. */
  paper: "#f5f5f7",
  /** Dark page behind the dark lockup and share image. The app's dark page colour. */
  night: "#0f0f10",
} as const;

/**
 * "LogBeam" as outlines, so the lockup looks the same everywhere without a font. Inter 4 (SIL Open
 * Font License), weight 600, optical size 32 (Display), tracking -0.02em, kerned and shaped with
 * HarfBuzz. Units: 100 per em, baseline at y 0.
 */
export const WORDMARK = {
  capHeight: 72.75,
  /** Left and right edges of the ink. */
  inkLeft: 6.03,
  inkRight: 414.45,
  /** How far the g drops below the baseline. */
  descent: 21.1,
  path: "M6 0V-72.8H19V-11.2H52.7V0ZM81.5 1.2Q73.9 1.2 68.2 -2.2Q62.4 -5.6 59.2 -11.7Q56 -17.7 56 -25.7Q56 -33.8 59.2 -39.8Q62.4 -45.9 68.2 -49.3Q73.9 -52.7 81.5 -52.7Q89.1 -52.7 94.8 -49.3Q100.5 -45.9 103.7 -39.8Q106.9 -33.8 106.9 -25.7Q106.9 -17.7 103.7 -11.7Q100.5 -5.6 94.8 -2.2Q89.1 1.2 81.5 1.2ZM81.5 -9.1Q85.4 -9.1 88.3 -11.1Q91.3 -13.1 92.8 -16.9Q94.4 -20.6 94.4 -25.7Q94.4 -30.9 92.8 -34.6Q91.3 -38.4 88.3 -40.4Q85.4 -42.4 81.5 -42.4Q77.6 -42.4 74.6 -40.4Q71.7 -38.4 70.1 -34.7Q68.5 -30.9 68.5 -25.7Q68.5 -20.6 70.1 -16.9Q71.7 -13.1 74.6 -11.1Q77.5 -9.1 81.5 -9.1ZM136.8 21.1Q130 21.1 125.1 19.1Q120.1 17.1 117.2 13.5Q114.3 9.8 113.6 4.8H125.6Q126.2 7 127.8 8.5Q129.3 10 131.6 10.8Q133.9 11.6 136.8 11.6Q142.6 11.6 145.8 8.5Q149 5.3 149 -0.6V-8.4H148.9Q147.3 -5.4 144.9 -3.5Q142.6 -1.5 139.7 -0.6Q136.8 0.3 133.3 0.3Q126.6 0.3 121.6 -3Q116.6 -6.4 113.8 -12.3Q111 -18.3 111 -26Q111 -33.9 113.8 -39.9Q116.6 -45.9 121.7 -49.2Q126.7 -52.6 133.3 -52.6Q136.6 -52.6 139.6 -51.7Q142.5 -50.7 144.9 -48.8Q147.3 -46.9 149 -43.9H149V-51.6H161.2V-1.3Q161.2 6.7 158 11.6Q154.8 16.5 149.3 18.8Q143.8 21.1 136.8 21.1ZM136.3 -9.8Q140.3 -9.8 143.3 -11.8Q146.3 -13.9 147.9 -17.5Q149.5 -21.2 149.5 -26.2Q149.5 -31.1 147.9 -34.8Q146.3 -38.5 143.3 -40.5Q140.3 -42.5 136.3 -42.5Q132.5 -42.5 129.6 -40.6Q126.7 -38.7 125.1 -35.1Q123.5 -31.4 123.5 -26.2Q123.5 -20.9 125.1 -17.3Q126.7 -13.6 129.6 -11.7Q132.5 -9.8 136.3 -9.8ZM170.7 0V-72.8H198.9Q206.5 -72.8 211.9 -70.4Q217.3 -68 220.2 -63.8Q223 -59.6 223 -53.8Q223 -49.7 221.5 -46.5Q219.9 -43.3 217.1 -41.2Q214.3 -39 210.4 -37.9V-37.8Q214.7 -37.3 218.2 -35.2Q221.7 -33 223.7 -29.4Q225.8 -25.7 225.8 -20.5Q225.8 -14.4 222.9 -9.8Q220 -5.1 214.3 -2.6Q208.5 0 200.1 0ZM183.4 -10.5H198.7Q205.3 -10.5 209 -13.2Q212.6 -15.9 212.6 -20.9Q212.6 -24.3 211 -26.7Q209.4 -29.2 206.4 -30.5Q203.3 -31.8 199 -31.8H183.4ZM183.4 -41.9H198.2Q202 -41.9 204.6 -43.2Q207.3 -44.4 208.7 -46.7Q210.1 -49 210.1 -52.1Q210.1 -56.8 207 -59.5Q203.8 -62.3 198.2 -62.3H183.4ZM255.1 1.2Q247.4 1.2 241.8 -2.3Q236.1 -5.7 233 -11.8Q230 -17.9 230 -25.7Q230 -33.6 233.1 -39.7Q236.3 -45.8 241.8 -49.3Q247.4 -52.7 254.6 -52.7Q260.2 -52.7 264.8 -50.8Q269.3 -48.8 272.6 -45.3Q275.8 -41.7 277.6 -36.8Q279.3 -31.8 279.3 -25.9V-22.6H234.9V-31.1H273.2L267.7 -28.8Q267.7 -33.1 266.1 -36.3Q264.5 -39.5 261.6 -41.2Q258.8 -43 254.8 -43Q250.9 -43 248.1 -41.2Q245.2 -39.5 243.6 -36.3Q242 -33.1 242 -28.8V-23.4Q242 -19 243.6 -15.6Q245.2 -12.3 248.2 -10.4Q251.2 -8.5 255.4 -8.5Q258.5 -8.5 260.9 -9.5Q263.3 -10.4 264.9 -12.1Q266.5 -13.7 267.2 -15.9H278.7Q277.8 -10.9 274.5 -7Q271.1 -3.2 266.2 -1Q261.2 1.2 255.1 1.2ZM302.1 0.8Q297 0.8 293 -0.9Q288.9 -2.6 286.6 -6.1Q284.3 -9.5 284.3 -14.6Q284.3 -19 286 -21.9Q287.6 -24.8 290.4 -26.5Q293.3 -28.2 296.9 -29.1Q300.6 -30 304.6 -30.4Q309.3 -30.9 312.2 -31.3Q315 -31.7 316.2 -32.6Q317.4 -33.4 317.4 -35.1V-35.5Q317.4 -37.7 316.2 -39.4Q315.1 -41.1 313 -42.1Q310.9 -43 307.9 -43Q305 -43 302.7 -42.1Q300.4 -41.1 299.1 -39.4Q297.8 -37.7 297.6 -35.5H285.8Q286.1 -40.7 288.8 -44.5Q291.6 -48.3 296.5 -50.5Q301.5 -52.6 308.2 -52.6Q313.2 -52.6 317.2 -51.4Q321.2 -50.2 324 -47.9Q326.7 -45.6 328.1 -42.4Q329.6 -39.2 329.6 -35.2V0H317.5V-7.3H317.3Q316.1 -5 314.1 -3.1Q312.2 -1.3 309.2 -0.2Q306.3 0.8 302.1 0.8ZM305.2 -8.3Q309.2 -8.3 311.9 -9.8Q314.7 -11.2 316 -13.7Q317.4 -16.1 317.4 -19.1V-24.7Q316.9 -24.3 315.7 -24Q314.6 -23.6 313.1 -23.3Q311.6 -23 309.8 -22.7Q308 -22.4 306.1 -22.1Q303.4 -21.8 301.2 -20.9Q299 -20 297.7 -18.6Q296.3 -17.1 296.3 -14.7Q296.3 -12.7 297.4 -11.3Q298.5 -9.8 300.5 -9.1Q302.5 -8.3 305.2 -8.3ZM338.5 0V-51.6H350.4V-40.3H349.5Q350.9 -44.4 353.4 -47.2Q355.8 -49.9 359.1 -51.2Q362.3 -52.6 365.9 -52.6Q371.9 -52.6 376.2 -49.2Q380.5 -45.8 381.4 -40.3H379.9Q380.9 -44 383.3 -46.8Q385.8 -49.5 389.4 -51.1Q392.9 -52.6 397.2 -52.6Q402.1 -52.6 406 -50.5Q409.9 -48.4 412.2 -44.2Q414.4 -40.1 414.4 -34V0H402.1V-32.3Q402.1 -37.4 399.3 -39.8Q396.5 -42.1 392.6 -42.1Q389.5 -42.1 387.2 -40.8Q384.9 -39.5 383.7 -37.1Q382.5 -34.8 382.5 -31.7V0H370.5V-32.8Q370.5 -37.1 367.8 -39.6Q365.2 -42.1 361.1 -42.1Q358.3 -42.1 356 -40.8Q353.6 -39.5 352.2 -37Q350.8 -34.5 350.8 -30.8V0Z",
} as const;

/**
 * The lockup, in mark units: the wordmark's caps are 42 tall, so the sun's round top rises above them
 * (a round, sliced shape needs that overshoot to hold its own next to solid letters). The wordmark
 * starts 20 after the tip of the longest tail.
 */
export const LOCKUP = {
  capHeight: 42,
  gap: 20,
} as const;

const fmt = (n: number) => String(Math.round(n * 1000) / 1000);
const titleTag = (title?: string) => (title ? `<title>${title.replace(/[<&]/g, "")}</title>` : "");

export interface MarkOptions {
  fill?: string;
  /** Accessible name; leave out where the mark is decoration. */
  title?: string;
  /**
   * A line of this colour drawn all round the outside of the mark, `width` mark units wide. The box
   * grows by `width` on every side so the line is never cut off; the mark itself keeps its size.
   */
  outline?: { color: string; width: number };
}

/** Size of the mark's box in mark units: tight to the mark, plus the outline when there is one. */
export function markBox(outline?: { width: number }): { width: number; height: number } {
  const w = outline?.width ?? 0;
  return { width: MARK.width + 2 * w, height: MARK.height + 2 * w };
}

/** Just the mark, tight to its box (or to its outline), on a transparent background. */
export function markSvg({ fill = BRAND_COLORS.ink, title, outline }: MarkOptions = {}): string {
  const w = outline?.width ?? 0;
  const box = markBox(outline);
  // The stroke is centred on the edge, so it is twice the outline's width; painting it under the
  // fill leaves only its outer half showing.
  const stroke = outline ? ` stroke="${outline.color}" stroke-width="${fmt(2 * w)}" stroke-linejoin="round" paint-order="stroke"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(-w)} ${fmt(-w)} ${fmt(box.width)} ${fmt(box.height)}"${title ? ' role="img"' : ""}>${titleTag(title)}<path fill="${fill}"${stroke} d="${MARK.path}"/></svg>\n`;
}

/** Size of the lockup in mark units: the mark's height plus the g's drop below the baseline. */
export function lockupSize(): { width: number; height: number } {
  const k = LOCKUP.capHeight / WORDMARK.capHeight;
  return {
    width: Math.ceil(MARK.width + LOCKUP.gap + (WORDMARK.inkRight - WORDMARK.inkLeft) * k),
    height: Math.ceil(Math.max(MARK.height, MARK.baseline + WORDMARK.descent * k)),
  };
}

/** Where the wordmark goes in the lockup: ink one gap after the mark, baseline on the sun's foot. */
function wordmarkTransform(): string {
  const k = LOCKUP.capHeight / WORDMARK.capHeight;
  return `translate(${fmt(MARK.width + LOCKUP.gap - WORDMARK.inkLeft * k)} ${MARK.baseline}) scale(${fmt(k)})`;
}

const lockupPaths = () => `<path d="${MARK.path}"/><path transform="${wordmarkTransform()}" d="${WORDMARK.path}"/>`;

export interface LockupOptions {
  /** Colour of mark and wordmark. */
  fill?: string;
  /** Solid background, with this much padding (in mark units) around the lockup. */
  background?: { color: string; padding: number };
  title?: string;
}

/** Mark and wordmark side by side. */
export function lockupSvg({ fill = BRAND_COLORS.ink, background, title = "LogBeam" }: LockupOptions = {}): string {
  const { width, height } = lockupSize();
  const p = background?.padding ?? 0;
  const box = `${-p} ${-p} ${width + 2 * p} ${height + 2 * p}`;
  const bg = background ? `<rect x="${-p}" y="${-p}" width="${width + 2 * p}" height="${height + 2 * p}" fill="${background.color}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img">${titleTag(title)}${bg}<g fill="${fill}">${lockupPaths()}</g></svg>\n`;
}

export interface TileOptions {
  background?: string;
  foreground?: string;
  /** Corner radius as a share of the side: 0 for icons the platform rounds itself (iOS, maskable). */
  radius?: number;
  /** Width of the mark as a share of the side. */
  markWidth?: number;
}

/** The app icon: the mark centred on a square tile, in a 100 x 100 box. */
export function tileSvg({ background = BRAND_COLORS.ink, foreground = BRAND_COLORS.white, radius = 0.225, markWidth = 0.6 }: TileOptions = {}): string {
  const k = (100 * markWidth) / MARK.width;
  const x = (100 - MARK.width * k) / 2;
  const y = (100 - MARK.height * k) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<rect width="100" height="100" rx="${fmt(100 * radius)}" fill="${background}"/>` +
    `<path transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(k)})" fill="${foreground}" d="${MARK.path}"/></svg>\n`
  );
}

/**
 * The browser tab icon: the bare mark, ink on light tab bars and white on dark ones. The mark runs
 * almost the full width of the square, because at 16 pixels every pixel counts.
 */
export function faviconSvg(): string {
  const side = MARK.width + 8;
  const x = (side - MARK.width) / 2;
  const y = (side - MARK.height) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}">` +
    `<style>path{fill:${BRAND_COLORS.ink}}@media (prefers-color-scheme:dark){path{fill:${BRAND_COLORS.white}}}</style>` +
    `<path transform="translate(${x} ${y})" d="${MARK.path}"/></svg>\n`
  );
}

export const SHARE_IMAGE = { width: 1200, height: 630 } as const;

/** The link preview (Open Graph) image: the lockup in the middle of a plain dark page. */
export function shareImageSvg(): string {
  const { width: W, height: H } = SHARE_IMAGE;
  const { width } = lockupSize();
  const k = 520 / width;
  const x = (W - width * k) / 2;
  // Centre the band from the top of the sun to the baseline, which is what the eye reads as the
  // lockup's middle; only the g's tail hangs below it.
  const y = H / 2 - (MARK.baseline / 2) * k;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` +
    `<rect width="${W}" height="${H}" fill="${BRAND_COLORS.night}"/>` +
    `<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(k)})" fill="${BRAND_COLORS.white}">${lockupPaths()}</g></svg>\n`
  );
}
