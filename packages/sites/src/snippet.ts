import type { Site } from "./types";

export const DEFAULT_SCRIPT_URL = "https://cdn.logbeam.io/script.js";

/** The <script> tag to paste into the site's <head>. Matches packages/script/src/embed.ts. */
export function installSnippet(site: Pick<Site, "publicKey" | "mode">, scriptUrl = DEFAULT_SCRIPT_URL): string {
  const mode = site.mode === "product" ? ' data-mode="product"' : "";
  return `<script defer src="${scriptUrl}" data-key="${site.publicKey}"${mode}></script>`;
}
