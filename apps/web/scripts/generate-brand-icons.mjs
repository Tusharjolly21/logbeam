#!/usr/bin/env node
/**
 * Regenerates lib/icons/brand-icons.generated.ts from the Simple Icons package (CC0-1.0).
 *
 *   node scripts/generate-brand-icons.mjs <latest-package-dir> <v11-package-dir>
 *
 * Both arguments are unpacked `npm pack simple-icons@<version>` directories. Simple Icons dropped
 * a few brands (LinkedIn, OpenAI, Slack, Windows, Microsoft Edge, Bing, Outlook, Amazon, Amazon S3) after v11, so those come from the v11 package.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [latestDir, legacyDir] = process.argv.slice(2);
if (!latestDir || !legacyDir) {
  console.error("usage: generate-brand-icons.mjs <latest-dir> <v11-dir>");
  process.exit(1);
}

/** id (what the dashboard asks for) -> [package, Simple Icons slug]. */
const BRANDS = {
  google: ["latest", "google"],
  duckduckgo: ["latest", "duckduckgo"],
  ecosia: ["latest", "ecosia"],
  baidu: ["latest", "baidu"],
  x: ["latest", "x"],
  github: ["latest", "github"],
  facebook: ["latest", "facebook"],
  instagram: ["latest", "instagram"],
  linkedin: ["legacy", "linkedin"],
  reddit: ["latest", "reddit"],
  youtube: ["latest", "youtube"],
  hackernews: ["latest", "ycombinator"],
  producthunt: ["latest", "producthunt"],
  devto: ["latest", "devdotto"],
  medium: ["latest", "medium"],
  substack: ["latest", "substack"],
  stackoverflow: ["latest", "stackoverflow"],
  wikipedia: ["latest", "wikipedia"],
  telegram: ["latest", "telegram"],
  whatsapp: ["latest", "whatsapp"],
  discord: ["latest", "discord"],
  slack: ["legacy", "slack"],
  pinterest: ["latest", "pinterest"],
  tiktok: ["latest", "tiktok"],
  twitch: ["latest", "twitch"],
  quora: ["latest", "quora"],
  mastodon: ["latest", "mastodon"],
  bluesky: ["latest", "bluesky"],
  threads: ["latest", "threads"],
  chatgpt: ["legacy", "openai"],
  perplexity: ["latest", "perplexity"],
  claude: ["latest", "claude"],
  gemini: ["latest", "googlegemini"],
  chrome: ["latest", "googlechrome"],
  safari: ["latest", "safari"],
  firefox: ["latest", "firefoxbrowser"],
  edge: ["legacy", "microsoftedge"],
  opera: ["latest", "opera"],
  brave: ["latest", "brave"],
  windows: ["legacy", "windows"],
  apple: ["latest", "apple"],
  android: ["latest", "android"],
  linux: ["latest", "linux"],
  // More referrer sources: search engines, social and chat apps, mail, AI assistants, platforms.
  bing: ["legacy", "microsoftbing"],
  kagi: ["latest", "kagi"],
  startpage: ["latest", "startpage"],
  qwant: ["latest", "qwant"],
  mojeek: ["latest", "mojeek"],
  sogou: ["latest", "sogou"],
  naver: ["latest", "naver"],
  googlenews: ["latest", "googlenews"],
  snapchat: ["latest", "snapchat"],
  vk: ["latest", "vk"],
  weibo: ["latest", "sinaweibo"],
  wechat: ["latest", "wechat"],
  line: ["latest", "line"],
  kakaotalk: ["latest", "kakaotalk"],
  messenger: ["latest", "messenger"],
  signal: ["latest", "signal"],
  xing: ["latest", "xing"],
  tumblr: ["latest", "tumblr"],
  vimeo: ["latest", "vimeo"],
  dribbble: ["latest", "dribbble"],
  behance: ["latest", "behance"],
  hashnode: ["latest", "hashnode"],
  indiehackers: ["latest", "indiehackers"],
  flipboard: ["latest", "flipboard"],
  feedly: ["latest", "feedly"],
  notion: ["latest", "notion"],
  gmail: ["latest", "gmail"],
  outlook: ["legacy", "microsoftoutlook"],
  protonmail: ["latest", "protonmail"],
  metaai: ["latest", "metaai"],
  mistral: ["latest", "mistralai"],
  deepseek: ["latest", "deepseek"],
  qwen: ["latest", "qwen"],
  kimi: ["latest", "kimi"],
  poe: ["latest", "poe"],
  huggingface: ["latest", "huggingface"],
  vercel: ["latest", "vercel"],
  netlify: ["latest", "netlify"],
  paypal: ["latest", "paypal"],
  shopify: ["latest", "shopify"],
  gumroad: ["latest", "gumroad"],
  lemonsqueezy: ["latest", "lemonsqueezy"],
  // Tools and companies the product names: AI assistants and crawlers, payments, frameworks.
  anthropic: ["latest", "anthropic"],
  meta: ["latest", "meta"],
  amazon: ["legacy", "amazon"],
  bytedance: ["latest", "bytedance"],
  cursor: ["latest", "cursor"],
  githubcopilot: ["latest", "githubcopilot"],
  windsurf: ["latest", "windsurf"],
  mcp: ["latest", "modelcontextprotocol"],
  stripe: ["latest", "stripe"],
  html: ["latest", "html5"],
  react: ["latest", "react"],
  nextjs: ["latest", "nextdotjs"],
  vue: ["latest", "vuedotjs"],
  nuxt: ["latest", "nuxt"],
  svelte: ["latest", "svelte"],
  astro: ["latest", "astro"],
  // Analytics tools LogBeam imports from.
  umami: ["latest", "umami"],
  posthog: ["latest", "posthog"],
  matomo: ["latest", "matomo"],
  simpleanalytics: ["latest", "simpleanalytics"],
  plausible: ["latest", "plausibleanalytics"],
  // Storage LogBeam exports to.
  cloudflare: ["latest", "cloudflare"],
  amazons3: ["legacy", "amazons3"],
  googlecloud: ["latest", "googlecloud"],
};

const dirs = { latest: latestDir, legacy: legacyDir };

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
const data = { latest: readData(latestDir), legacy: readData(legacyDir) };
const version = (dir) => JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version;

/** Relative luminance 0..1 of an RRGGBB colour. */
function luminance(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const entries = Object.entries(BRANDS).map(([id, [pkg, slug]]) => {
  const svg = readFileSync(join(dirs[pkg], "icons", `${slug}.svg`), "utf8");
  const title = /<title>([^<]+)<\/title>/.exec(svg)?.[1];
  const path = /<path d="([^"]+)"/.exec(svg)?.[1];
  if (!title || !path) throw new Error(`cannot read ${slug}`);
  const hex = data[pkg].find((i) => i.title === title)?.hex;
  if (!hex) throw new Error(`no colour for ${title}`);
  // Near-black marks (GitHub, X, Apple...) take the text colour so they stay visible in dark mode.
  const color = luminance(hex) < 0.06 ? null : `#${hex.toLowerCase()}`;
  return `  ${id}: { title: ${JSON.stringify(title)}, color: ${JSON.stringify(color)}, path: ${JSON.stringify(path)} },`;
});

const out = `// GENERATED by scripts/generate-brand-icons.mjs. Do not edit by hand.
// Logos from Simple Icons (simple-icons@${version(latestDir)}; LinkedIn, OpenAI, Slack, Windows, Microsoft Edge, Bing, Outlook, Amazon and Amazon S3 from
// simple-icons@${version(legacyDir)}), released under CC0-1.0: https://github.com/simple-icons/simple-icons
// The logos remain trademarks of their owners; they are used here only to identify them.
export interface BrandIconData {
  readonly title: string;
  /** Brand colour, or null for a near-black mark that should follow the text colour. */
  readonly color: string | null;
  /** SVG path data on a 24x24 canvas. */
  readonly path: string;
}

export const BRAND_ICON_DATA = {
${entries.join("\n")}
} as const satisfies Record<string, BrandIconData>;
`;
const target = join(dirname(fileURLToPath(import.meta.url)), "../lib/icons/brand-icons.generated.ts");
writeFileSync(target, out);
console.log(`wrote ${entries.length} icons to ${target}`);
