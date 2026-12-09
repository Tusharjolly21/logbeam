/**
 * The "Install with AI" prompt: one message a coding agent (Claude Code, Codex, Cursor, Copilot...) can follow to add
 * the tracking script in the right place for the project's framework. It is self-contained (the tag, where it goes,
 * what not to touch) so it works in any agent, with or without web access. The npm package is not published yet, so
 * it always uses the script tag from the CDN.
 */

export type InstallAddon = "vitals" | "scroll";

export const INSTALL_ADDONS: readonly InstallAddon[] = ["vitals", "scroll"];

export interface AgentPromptInput {
  /** The site the script is for, "example.com". Named so the agent can tell projects apart. */
  domain: string;
  /** The site's tracking tag, as installSnippet() builds it (key and mode already in it). */
  snippet: string;
  /** Add-on tags to load next to the tracking tag, in order. */
  addons: readonly { name: InstallAddon; src: string }[];
  /** The public install guides, "https://logbeam.io/docs". */
  docsUrl: string;
}

/** Where the tag goes, by framework: the part an agent would otherwise have to guess. */
const PLACES = [
  "Next.js App Router: app/layout.tsx, using next/script with strategy=\"afterInteractive\". Pages Router: pages/_app.tsx, the same way.",
  "Vite, React, Vue, Svelte or plain HTML: index.html (or every page's <head>).",
  "SvelteKit: src/app.html. Nuxt: app.head.script in nuxt.config.ts. Astro: the shared layout's <head>.",
  "Anything else: the one layout or template every page uses.",
] as const;

export function addonTag(src: string): string {
  return `<script defer src="${src}"></script>`;
}

/** The prompt, as plain text with line breaks, ready to paste. */
export function agentInstallPrompt({ domain, snippet, addons, docsUrl }: AgentPromptInput): string {
  const tags = [snippet, ...addons.map((a) => addonTag(a.src))];
  const lines = [
    `Add LogBeam analytics to this project (the website ${domain}).`,
    "",
    `Load ${tags.length === 1 ? "this script" : "these scripts"} once, on every page, in the shared <head> or root layout:`,
    "",
    ...tags,
    "",
    "Where it goes:",
    ...PLACES.map((p) => `- ${p}`),
    "",
    "Rules:",
    "- Keep every attribute exactly as written. Don't install a package for this.",
    "- Don't add cookies, a consent banner or router code: page views on client-side navigation are counted automatically.",
    "- Don't change anything else.",
    "",
    `When you're done, tell me which file you changed. Guides: ${docsUrl}`,
  ];
  return lines.join("\n");
}


const ADDON_NAMES: Record<InstallAddon, string> = { vitals: "web vitals", scroll: "scroll depth" };

/** A short prompt that adds one add-on next to a LogBeam script that is already installed. */
export function agentAddonPrompt({ domain, addon, src, scriptSrc }: { domain: string; addon: InstallAddon; src: string; scriptSrc: string }): string {
  return [
    `Add LogBeam ${ADDON_NAMES[addon]} to this project (the website ${domain}).`,
    "",
    `Find where the LogBeam script (${scriptSrc}) is loaded and add this tag right next to it, once, so it loads on every page:`,
    "",
    addonTag(src),
    "",
    "Keep it exactly as written and don't change anything else. When you're done, tell me which file you changed.",
  ].join("\n");
}
