import type { MarkId } from "@/lib/icons/brands";
import type { IconName } from "@/lib/marketing/content";

/** Building blocks shared by every install guide (lib/docs/guides*.ts). */

/** The address every snippet loads. */
export const SCRIPT_SRC = "https://cdn.logbeam.io/script.js";
/** Stands in for the project key; the site's settings in LogBeam show the real one. */
export const KEY_PLACEHOLDER = "lb_live_...";

export const SCRIPT_TAG = `<script defer src="${SCRIPT_SRC}" data-key="${KEY_PLACEHOLDER}"></script>`;

/** Queues calls made before the script has loaded; the script replays them. */
export const STUB = `<script>
  window.logbeam = window.logbeam || function () { (logbeam.q = logbeam.q || []).push(arguments) };
</script>`;

export type DocBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[] }
  | { kind: "code"; label: string; code: string }
  | { kind: "table"; head: readonly string[]; rows: readonly (readonly string[])[] };

export interface DocSection {
  /** Anchor on the page. */
  id: string;
  icon: IconName;
  title: string;
  blocks: readonly DocBlock[];
}

/** Where a guide is listed: code frameworks, or hosted site builders and tag managers. */
export type GuideKind = "framework" | "builder";

export interface InstallGuide {
  /** /docs/install/<slug>. */
  slug: string;
  /** "Next.js". */
  name: string;
  /** The page title, where "Add analytics to a <name> site" reads wrong (a tag manager is not a site). */
  title?: string;
  kind: GuideKind;
  mark: MarkId;
  /** The page's meta description. */
  description: string;
  /** One or two sentences under the title. */
  lead: string;
  /** Where the tag goes in this framework: the part that differs between guides. */
  setup: readonly DocSection[];
}

export const p = (text: string): DocBlock => ({ kind: "p", text });
export const code = (label: string, text: string): DocBlock => ({ kind: "code", label, code: text });

/** Page views on client-side navigation: true of every single-page framework, said once per guide. */
export const SPA_NOTE = p(
  "Client-side navigations are recorded as page views automatically: the script follows `history.pushState`, `replaceState` and back and forward. Changes to the `#hash` alone are ignored.",
);

export const TS_GLOBAL = `// logbeam.d.ts: lets TypeScript know about the function the script adds
declare global {
  interface Window {
    logbeam?: (command: string, ...args: unknown[]) => unknown;
  }
}
export {};`;

