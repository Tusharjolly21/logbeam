/**
 * The "Install with AI" prompt: one message a coding agent (Claude Code, Codex, Cursor, Copilot...) can follow to add
 * the tracking script in the right place for the project's framework. It is self-contained (the tag, where it goes,
 * what not to touch) so it works in any agent, with or without web access. The npm package is not published yet, so
 * it always uses the script tag from the CDN.
 *
 * Shaped by a real run in Claude Code: it names the hosts a Content Security Policy must allow (the agent otherwise
 * has to break "change nothing else" and sniff the event host), says localhost is refused on purpose, and asks the
 * agent to decide and report instead of asking questions.
 */

import { listPhrase, type PromptSection, soloPrompt } from "./prompt-builder";

export type InstallAddon = "vitals" | "scroll" | "problems";

export const INSTALL_ADDONS: readonly InstallAddon[] = ["vitals", "scroll", "problems"];

/** The one extra step the problems add-on may need: marking a not found page that doesn't say so. */
export const NOT_FOUND_MARK = '<meta name="logbeam-404">';

/** Steps that follow the tags, for the add-ons chosen. */
function addonNotes(addons: readonly { name: InstallAddon }[]): string[] {
  if (!addons.some((a) => a.name === "problems")) return [];
  return [
    "",
    `Not found pages: LogBeam counts a page as not found when the server answers 404, or the page's title or main heading says "404" or "not found". If the site has its own not found page (Next.js not-found.tsx, a 404.html, a catch-all route) that says neither, add ${NOT_FOUND_MARK} to that page's <head>. Change nothing else on it.`,
  ];
}

export interface AgentPromptInput {
  /** The site the script is for, "example.com". Named so the agent can tell projects apart. */
  domain: string;
  /** The site's tracking tag, as installSnippet() builds it (key and mode already in it). */
  snippet: string;
  /** Add-on tags to load next to the tracking tag, in order. */
  addons: readonly { name: InstallAddon; src: string }[];
  /** The public install guides, "https://logbeam.io/docs". */
  docsUrl: string;
  /** Origins a Content Security Policy must allow: where the script loads from, and where it sends events. */
  hosts: { script: string; events: string };
  /** Origins the collector accepts events from, "https://example.com" (the site's allowed origins). */
  origins: readonly string[];
}

/** Where the tag goes, by framework: the part an agent would otherwise have to guess. */
const PLACES = [
  "Next.js App Router: app/layout.tsx, using next/script with strategy=\"afterInteractive\". Pages Router: pages/_app.tsx, the same way.",
  "Vite, React, Vue, Svelte or plain HTML: index.html (or every page's <head>).",
  "SvelteKit: src/app.html. Nuxt: app.head.script in nuxt.config.ts. Astro: the shared layout's <head>.",
  "Anything else: the one layout or template every page uses.",
] as const;

/** "https://a.com and https://www.a.com", or "https://a.com, https://b.com and https://c.com". */
function listOrigins(origins: readonly string[]): string {
  return origins.length ? listPhrase(origins) : "your site's own domain";
}

export function addonTag(src: string): string {
  return `<script defer src="${src}"></script>`;
}

/** The tracking script, with any chosen add-on tags right after it. */
export function installSection({ domain, snippet, addons, docsUrl, hosts, origins }: AgentPromptInput): PromptSection {
  const tags = [snippet, ...addons.map((a) => addonTag(a.src))];
  return {
    label: tags.length === 1 ? "Add the tracking script" : `Add the tracking script, with ${listPhrase(addons.map((a) => ADDON_NAMES[a.name]))}`,
    lead: (where) => `Add LogBeam analytics to ${where}.`,
    before: [
      `Load ${tags.length === 1 ? "this script" : "these scripts"} once, on every page, in the shared <head> or root layout. If a LogBeam script is already there, keep one copy and make it match:`,
      "",
      ...tags,
      "",
      "Where it goes:",
      ...PLACES.map((p) => `- ${p}`),
      "",
      `If the site sets a Content Security Policy (a header, middleware or <meta> tag), allow LogBeam there too: add ${hosts.script} to script-src and ${hosts.events} to connect-src. Leave the rest of the policy as it is.`,
      "",
      `Checking it: LogBeam only accepts events from ${listOrigins(origins)}, so events from localhost are refused on purpose. Locally, just check that the script loads without errors; visits count once the change is live on ${domain}.`,
      ...addonNotes(addons),
    ],
    rules: ["decide", "keepAttributes", "noPackage", "noCookies", "optOut", "nothingElse"],
    footer: `Guides: ${docsUrl}`,
  };
}

/** The install prompt, as plain text with line breaks, ready to paste. */
export function agentInstallPrompt(input: AgentPromptInput): string {
  return soloPrompt(installSection(input), { domain: input.domain, scriptSrc: "" });
}

const ADDON_NAMES: Record<InstallAddon, string> = { vitals: "web vitals", scroll: "scroll depth", problems: "site problems" };

/** Add-on tags for a site whose LogBeam script is already installed: each goes right next to it. */
export function addonsSection({ addons, scriptSrc }: { addons: readonly { name: InstallAddon; src: string }[]; scriptSrc: string }): PromptSection {
  const names = listPhrase(addons.map((a) => ADDON_NAMES[a.name]));
  return {
    label: `Add ${names}`,
    lead: (where) => `Add LogBeam ${names} to ${where}.`,
    before: [
      `Find where the LogBeam script (${scriptSrc}) is loaded and add ${addons.length === 1 ? "this tag" : "these tags"} right next to it, once, so ${addons.length === 1 ? "it loads" : "they load"} on every page:`,
      "",
      ...addons.map((a) => addonTag(a.src)),
      ...addonNotes(addons),
    ],
    rules: ["keepAttributes", "nothingElse"],
  };
}

/** A short prompt that adds one add-on next to a LogBeam script that is already installed. */
export function agentAddonPrompt({ domain, addon, src, scriptSrc }: { domain: string; addon: InstallAddon; src: string; scriptSrc: string }): string {
  return soloPrompt(addonsSection({ addons: [{ name: addon, src }], scriptSrc }), { domain, scriptSrc });
}
