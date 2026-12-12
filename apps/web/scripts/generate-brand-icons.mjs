#!/usr/bin/env node
/**
 * Regenerates the bundled brand logos:
 *
 *   - lib/icons/brand-icons.generated.ts: every brand's one-colour mark (24x24 path) and whether it has full-colour art;
 *   - public/logos/<id>.svg (and <id>-dark.svg): the brand's official full-colour mark, where its real logo has more
 *     than one colour or a gradient (Google's four-colour G, Gemini's gradient spark, Slack, Chrome...).
 *
 *   node scripts/generate-brand-icons.mjs <simple-icons-dir> <simple-icons-v11-dir> <iconify-logos-dir> <lobehub-static-svg-dir>
 *
 * Each argument is an unpacked `npm pack` directory: simple-icons@latest and simple-icons@11 (CC0-1.0),
 * @iconify-json/logos (Gil Barbara's SVG Logos, CC0-1.0) and @lobehub/icons-static-svg (MIT). Simple Icons dropped a
 * few brands (LinkedIn, OpenAI, Slack, Windows, Microsoft Edge, Bing, Outlook, Amazon, Amazon S3) after v11, so those
 * come from the v11 package. Marks no package has (Dodo Payments' favicon, Polar's mark, Instagram's gradient glyph, Amplitude's one-colour
 * mark, which is SVG Logos' amplitude-icon scaled to 24x24, and the Pirsch, Rybbit and OpenPanel marks, each the
 * one-colour logo from its own site's header scaled to 24x24)
 * are in scripts/brand-art/, copied from the companies' own sites and packages. The art is minified with svgo (npx).
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [latestDir, legacyDir, logosDir, lobeDir] = process.argv.slice(2);
if (!latestDir || !legacyDir || !logosDir || !lobeDir) {
  console.error("usage: generate-brand-icons.mjs <simple-icons-dir> <simple-icons-v11-dir> <iconify-logos-dir> <lobehub-dir>");
  process.exit(1);
}
const here = dirname(fileURLToPath(import.meta.url));
const artDir = join(here, "brand-art");

/**
 * id (what the dashboard asks for) -> its marks.
 * - mono: the one-colour mark: [package, Simple Icons slug], ["lobe", LobeHub name] or ["file", name in scripts/brand-art].
 * - art: the official full-colour mark, "logos:<name>", "lobe:<name>" or "file:<name>". Left out where the real logo
 *   is one colour (GitHub, X, Stripe...): the mono mark is the logo.
 * - title: the name, where the source spells it differently from the company.
 * - keepDarkParts: the art's near-black parts belong on any background (the dodo on its lime disc, Tux's body), so no
 *   dark-mode copy is made.
 */
/** id (what the dashboard asks for) -> [package, Simple Icons slug]. */
const BRANDS = {
  google: { mono: ["latest", "google"], art: "logos:google-icon" },
  duckduckgo: { mono: ["latest", "duckduckgo"], art: "logos:duckduckgo" },
  ecosia: { mono: ["latest", "ecosia"] },
  baidu: { mono: ["latest", "baidu"] },
  x: { mono: ["latest", "x"] },
  github: { mono: ["latest", "github"] },
  facebook: { mono: ["latest", "facebook"] },
  instagram: { mono: ["latest", "instagram"], art: "file:instagram" },
  linkedin: { mono: ["legacy", "linkedin"] },
  reddit: { mono: ["latest", "reddit"] },
  youtube: { mono: ["latest", "youtube"] },
  hackernews: { mono: ["latest", "ycombinator"] },
  producthunt: { mono: ["latest", "producthunt"] },
  devto: { mono: ["latest", "devdotto"] },
  medium: { mono: ["latest", "medium"], art: "logos:medium-icon" },
  substack: { mono: ["latest", "substack"] },
  stackoverflow: { mono: ["latest", "stackoverflow"], art: "logos:stackoverflow-icon" },
  wikipedia: { mono: ["latest", "wikipedia"] },
  telegram: { mono: ["latest", "telegram"] },
  whatsapp: { mono: ["latest", "whatsapp"] },
  discord: { mono: ["latest", "discord"] },
  slack: { mono: ["legacy", "slack"], art: "logos:slack-icon" },
  pinterest: { mono: ["latest", "pinterest"] },
  tiktok: { mono: ["latest", "tiktok"], art: "logos:tiktok-icon" },
  twitch: { mono: ["latest", "twitch"] },
  quora: { mono: ["latest", "quora"] },
  mastodon: { mono: ["latest", "mastodon"], art: "logos:mastodon-icon" },
  bluesky: { mono: ["latest", "bluesky"] },
  threads: { mono: ["latest", "threads"] },
  chatgpt: { mono: ["legacy", "openai"] },
  perplexity: { mono: ["latest", "perplexity"] },
  claude: { mono: ["latest", "claude"] },
  gemini: { mono: ["latest", "googlegemini"], art: "logos:google-gemini-icon", keepDarkParts: true },
  chrome: { mono: ["latest", "googlechrome"], art: "logos:chrome" },
  safari: { mono: ["latest", "safari"], art: "logos:safari" },
  firefox: { mono: ["latest", "firefoxbrowser"], art: "logos:firefox" },
  edge: { mono: ["legacy", "microsoftedge"], art: "logos:microsoft-edge" },
  opera: { mono: ["latest", "opera"], art: "logos:opera" },
  brave: { mono: ["latest", "brave"], art: "logos:brave" },
  windows: { mono: ["legacy", "windows"] },
  apple: { mono: ["latest", "apple"] },
  android: { mono: ["latest", "android"] },
  linux: { mono: ["latest", "linux"], art: "logos:linux-tux", keepDarkParts: true },
  // More referrer sources: search engines, social and chat apps, mail, AI assistants, platforms.
  bing: { mono: ["legacy", "microsoftbing"], art: "logos:bing" },
  kagi: { mono: ["latest", "kagi"] },
  startpage: { mono: ["latest", "startpage"] },
  qwant: { mono: ["latest", "qwant"] },
  mojeek: { mono: ["latest", "mojeek"] },
  sogou: { mono: ["latest", "sogou"] },
  naver: { mono: ["latest", "naver"] },
  googlenews: { mono: ["latest", "googlenews"] },
  snapchat: { mono: ["latest", "snapchat"] },
  vk: { mono: ["latest", "vk"] },
  weibo: { mono: ["latest", "sinaweibo"] },
  wechat: { mono: ["latest", "wechat"] },
  line: { mono: ["latest", "line"] },
  kakaotalk: { mono: ["latest", "kakaotalk"] },
  messenger: { mono: ["latest", "messenger"], art: "logos:messenger" },
  signal: { mono: ["latest", "signal"] },
  xing: { mono: ["latest", "xing"] },
  tumblr: { mono: ["latest", "tumblr"] },
  vimeo: { mono: ["latest", "vimeo"] },
  dribbble: { mono: ["latest", "dribbble"], art: "logos:dribbble-icon" },
  behance: { mono: ["latest", "behance"] },
  hashnode: { mono: ["latest", "hashnode"] },
  indiehackers: { mono: ["latest", "indiehackers"] },
  flipboard: { mono: ["latest", "flipboard"] },
  feedly: { mono: ["latest", "feedly"] },
  notion: { mono: ["latest", "notion"] },
  gmail: { mono: ["latest", "gmail"], art: "logos:google-gmail" },
  outlook: { mono: ["legacy", "microsoftoutlook"] },
  protonmail: { mono: ["latest", "protonmail"] },
  metaai: { mono: ["latest", "metaai"], art: "lobe:metaai-color" },
  mistral: { mono: ["latest", "mistralai"], art: "lobe:mistral-color" },
  deepseek: { mono: ["latest", "deepseek"] },
  qwen: { mono: ["latest", "qwen"], art: "lobe:qwen-color" },
  kimi: { mono: ["latest", "kimi"], art: "lobe:kimi-color" },
  poe: { mono: ["latest", "poe"], art: "lobe:poe-color" },
  copilot: { mono: ["lobe", "copilot"], art: "lobe:copilot-color" },
  grok: { mono: ["lobe", "grok"] },
  phind: { mono: ["lobe", "phind"], title: "Phind" },
  huggingface: { mono: ["latest", "huggingface"], art: "logos:hugging-face-icon" },
  vercel: { mono: ["latest", "vercel"] },
  netlify: { mono: ["latest", "netlify"] },
  paypal: { mono: ["latest", "paypal"], art: "logos:paypal" },
  shopify: { mono: ["latest", "shopify"], art: "logos:shopify" },
  gumroad: { mono: ["latest", "gumroad"] },
  lemonsqueezy: { mono: ["latest", "lemonsqueezy"] },
  // Tools and companies the product names: AI assistants and crawlers, payments, frameworks.
  anthropic: { mono: ["latest", "anthropic"] },
  meta: { mono: ["latest", "meta"], art: "logos:meta-icon" },
  amazon: { mono: ["legacy", "amazon"] },
  bytedance: { mono: ["latest", "bytedance"], art: "lobe:bytedance-color" },
  cursor: { mono: ["latest", "cursor"] },
  githubcopilot: { mono: ["latest", "githubcopilot"] },
  windsurf: { mono: ["latest", "windsurf"] },
  mcp: { mono: ["latest", "modelcontextprotocol"] },
  stripe: { mono: ["latest", "stripe"] },
  dodo: { mono: ["latest", "dodopayments"], art: "file:dodo", keepDarkParts: true },
  polar: { mono: ["file", "polar"] },
  html: { mono: ["latest", "html5"] },
  react: { mono: ["latest", "react"] },
  nextjs: { mono: ["latest", "nextdotjs"] },
  vue: { mono: ["latest", "vuedotjs"], art: "logos:vue" },
  nuxt: { mono: ["latest", "nuxt"] },
  svelte: { mono: ["latest", "svelte"] },
  astro: { mono: ["latest", "astro"], art: "logos:astro-icon" },
  angular: { mono: ["latest", "angular"], art: "logos:angular-icon" },
  gatsby: { mono: ["latest", "gatsby"] },
  reactrouter: { mono: ["latest", "reactrouter"], art: "logos:react-router" },
  docusaurus: { mono: ["latest", "docusaurus"], art: "logos:docusaurus" },
  hugo: { mono: ["latest", "hugo"] },
  jekyll: { mono: ["latest", "jekyll"] },
  eleventy: { mono: ["latest", "eleventy"] },
  laravel: { mono: ["latest", "laravel"] },
  django: { mono: ["latest", "django"] },
  rails: { mono: ["latest", "rubyonrails"] },
  // Site builders and tag managers the install guides cover.
  wordpress: { mono: ["latest", "wordpress"], art: "logos:wordpress-icon" },
  webflow: { mono: ["latest", "webflow"] },
  framer: { mono: ["latest", "framer"] },
  wix: { mono: ["latest", "wix"] },
  squarespace: { mono: ["latest", "squarespace"] },
  ghost: { mono: ["latest", "ghost"] },
  googletagmanager: { mono: ["latest", "googletagmanager"], art: "logos:google-tag-manager" },
  // Analytics tools LogBeam imports from.
  umami: { mono: ["latest", "umami"] },
  posthog: { mono: ["latest", "posthog"], art: "logos:posthog-icon" },
  matomo: { mono: ["latest", "matomo"], art: "logos:matomo-icon", keepDarkParts: true },
  simpleanalytics: { mono: ["latest", "simpleanalytics"] },
  plausible: { mono: ["latest", "plausibleanalytics"] },
  fathom: { mono: ["latest", "fathom"] },
  // Other analytics tools the compare pages name.
  mixpanel: { mono: ["latest", "mixpanel"] },
  amplitude: { mono: ["file", "amplitude"], art: "logos:amplitude-icon" },
  pirsch: { mono: ["file", "pirsch"] },
  rybbit: { mono: ["file", "rybbit"] },
  openpanel: { mono: ["file", "openpanel"] },
  // Storage LogBeam exports to.
  cloudflare: { mono: ["latest", "cloudflare"], art: "logos:cloudflare-icon" },
  amazons3: { mono: ["legacy", "amazons3"], art: "logos:aws-s3" },
  googlecloud: { mono: ["latest", "googlecloud"], art: "logos:google-cloud" },
};
/** Text colours of the two themes (app/globals.css --text-primary): what "currentColor" and near-black art become. */
const INK = { light: "#1d1d1f", dark: "#f5f5f7" };

function readData(dir) {
  for (const rel of ["data/simple-icons.json", "_data/simple-icons.json"]) {
    try {
      const raw = JSON.parse(readFileSync(join(dir, rel), "utf8"));
      return Array.isArray(raw) ? raw : raw.icons;
    } catch {
      /* try the next layout */
    }
  }
  throw new Error(`no simple-icons.json in ${dir}`);
}
const simple = { latest: { dir: latestDir, data: readData(latestDir) }, legacy: { dir: legacyDir, data: readData(legacyDir) } };
const version = (dir) => JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version;
const logos = JSON.parse(readFileSync(join(logosDir, "icons.json"), "utf8"));

/** Relative luminance 0..1 of an RRGGBB colour. */
function luminance(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const six = (hex) => (hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex);

/** The one-colour mark: title, colour (null = near-black, follows the text colour) and 24x24 path. */
function mono([pkg, slug]) {
  if (pkg === "file") {
    const svg = readFileSync(join(artDir, `${slug}.svg`), "utf8");
    const title = /<title>([^<]+)<\/title>/.exec(svg)?.[1];
    const [, hex, path] = /<path fill="#([0-9a-fA-F]{6})" d="([^"]+)"/.exec(svg) ?? [];
    if (!title || !path || !/viewBox="0 0 24 24"/.test(svg)) throw new Error(`cannot read brand-art/${slug}.svg`);
    return { title, hex, path };
  }
  if (pkg === "lobe") {
    // LobeHub's one-colour marks: 24x24, in the text colour, sometimes in several paths (joined: they never overlap).
    const svg = readFileSync(join(lobeDir, "icons", `${slug}.svg`), "utf8");
    const title = /<title>([^<]+)<\/title>/.exec(svg)?.[1];
    const paths = [...svg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
    if (!title || !paths.length || !/viewBox="0 0 24 24"/.test(svg)) throw new Error(`cannot read lobe ${slug}`);
    return { title, hex: "000000", path: paths.join("") };
  }
  const { dir, data } = simple[pkg];
  const svg = readFileSync(join(dir, "icons", `${slug}.svg`), "utf8");
  const title = /<title>([^<]+)<\/title>/.exec(svg)?.[1];
  const path = /<path d="([^"]+)"/.exec(svg)?.[1];
  if (!title || !path) throw new Error(`cannot read ${slug}`);
  const hex = data.find((i) => i.title === title)?.hex;
  if (!hex) throw new Error(`no colour for ${title}`);
  return { title, hex, path };
}

/** The full-colour mark as a standalone SVG document. */
function artSvg(source) {
  const [kind, name] = source.split(":");
  if (kind === "logos") {
    const icon = logos.icons[name];
    if (!icon) throw new Error(`no ${name} in @iconify-json/logos`);
    const w = icon.width ?? logos.width ?? 256;
    const h = icon.height ?? logos.height ?? 256;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.left ?? 0} ${icon.top ?? 0} ${w} ${h}">${icon.body}</svg>`;
  }
  if (kind === "lobe") return readFileSync(join(lobeDir, "icons", `${name}.svg`), "utf8");
  if (kind === "file") return readFileSync(join(artDir, `${name}.svg`), "utf8");
  throw new Error(`unknown art source ${source}`);
}

/** Sizes from the viewBox only (the page sets the size), no title (the logos are decorative), no "currentColor". */
function tidy(svg) {
  return svg
    .replace(/<title>[^<]*<\/title>/g, "")
    .replace(/<svg\b[^>]*>/, (tag) => {
      const bare = tag.replace(/\s(?:width|height|style)="[^"]*"/g, "");
      // Shapes with no fill of their own (or a group's) are black: say so, so the dark copy can change them too.
      const unfilled = /<(?:path|circle|rect|ellipse|polygon)\b(?![^>]*\bfill)[^>]*>/.test(svg) && !/<g\b[^>]*\bfill=/.test(svg);
      return /\sfill=/.test(bare) || !unfilled ? bare : bare.replace("<svg", '<svg fill="#000000"');
    })
    .replace(/currentColor/g, INK.light);
}

/** The same art for dark mode: near-black parts (TikTok's note, Astro's A, Kimi's K) take the dark theme's text colour. */
function darken(svg) {
  let changed = false;
  const out = svg.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|\bblack\b/g, (m, hex) => {
    if (!hex ? true : luminance(six(hex)) < 0.02) {
      changed = true;
      return INK.dark;
    }
    return m;
  });
  return changed ? out : null;
}

const publicDir = join(here, "../public/logos");
rmSync(publicDir, { recursive: true, force: true });
mkdirSync(publicDir, { recursive: true });

const entries = Object.entries(BRANDS).map(([id, spec]) => {
  const { title, hex, path } = mono(spec.mono);
  // Near-black marks (GitHub, X, Apple...) take the text colour so they stay visible in dark mode.
  const color = luminance(hex) < 0.06 ? null : `#${hex.toLowerCase()}`;
  let art = "null";
  if (spec.art) {
    const light = tidy(artSvg(spec.art));
    const dark = spec.keepDarkParts ? null : darken(light);
    writeFileSync(join(publicDir, `${id}.svg`), light);
    if (dark) writeFileSync(join(publicDir, `${id}-dark.svg`), dark);
    art = `{ dark: ${Boolean(dark)} }`;
  }
  return { id, title: spec.title ?? title, color, path, art };
});

// Minify the art, then stamp each logo with a hash of its files so a changed logo is never served from a stale cache.
execFileSync("npx", ["--yes", "svgo@4", "--quiet", "-f", publicDir, "--multipass"], { stdio: "inherit" });
const files = readdirSync(publicDir);
const stamp = (id) =>
  createHash("sha256")
    .update(files.filter((f) => f === `${id}.svg` || f === `${id}-dark.svg`).sort().map((f) => readFileSync(join(publicDir, f))).join("\n"))
    .digest("hex")
    .slice(0, 8);

const lines = entries.map(({ id, title, color, path, art }) => {
  const a = art === "null" ? art : art.replace(" }", `, v: "${stamp(id)}" }`);
  return `  ${id}: { title: ${JSON.stringify(title)}, color: ${JSON.stringify(color)}, path: ${JSON.stringify(path)}, art: ${a} },`;
});

const out = `// GENERATED by scripts/generate-brand-icons.mjs. Do not edit by hand.
// One-colour marks from Simple Icons (simple-icons@${version(latestDir)}; LinkedIn, OpenAI, Slack, Windows, Microsoft Edge, Bing, Outlook, Amazon and
// Amazon S3 from simple-icons@${version(legacyDir)}), released under CC0-1.0: https://github.com/simple-icons/simple-icons
// Full-colour marks (public/logos) from SVG Logos (CC0-1.0, https://github.com/gilbarbara/logos), LobeHub Icons
// (MIT, https://github.com/lobehub/lobe-icons) and the companies' own sites (scripts/brand-art).
// The logos remain trademarks of their owners; they are used here only to identify them.
export interface BrandIconData {
  readonly title: string;
  /** Brand colour, or null for a near-black mark that should follow the text colour. */
  readonly color: string | null;
  /** The one-colour mark: SVG path data on a 24x24 canvas. */
  readonly path: string;
  /**
   * The official full-colour mark, served from public/logos/<id>.svg, or null when the logo is one colour (then
   * \`path\` in \`color\` is the logo). \`dark\`: a <id>-dark.svg exists for dark backgrounds. \`v\`: hash of the files.
   */
  readonly art: { readonly dark: boolean; readonly v: string } | null;
}

export const BRAND_ICON_DATA = {
${lines.join("\n")}
} as const satisfies Record<string, BrandIconData>;
`;
writeFileSync(join(here, "../lib/icons/brand-icons.generated.ts"), out);
console.log(`wrote ${lines.length} logos (${files.length} art files)`);
