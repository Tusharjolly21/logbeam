import type { ShareCard } from "@logbeam/sites";

/** Share-link names, limits and snippets that the browser needs too: no server-only imports here. */

export const MIN_SHARE_PASSWORD = 6;
export const MAX_SHARE_PASSWORD = 200;

/** Names and help text of each card, for the settings toggles and the page. */
export const SHARE_CARD_INFO: Record<ShareCard, { label: string; hint: string }> = {
  chart: { label: "Visitors and chart", hint: "Visitors, pageviews, bounce rate, visit length and the chart." },
  pages: { label: "Pages", hint: "Top pages, entry and exit pages." },
  sources: { label: "Sources", hint: "Referrers, channels and campaigns." },
  devices: { label: "Devices", hint: "Browsers, operating systems and screen types." },
  countries: { label: "Countries", hint: "Map, countries, regions and cities." },
  events: { label: "Events", hint: "Custom events and their properties." },
  active_times: { label: "Active times", hint: "Busiest days and hours." },
};

/** The iframe snippet for embedding a shared dashboard. */
export function embedSnippet(origin: string, token: string, theme: "auto" | "light" | "dark" = "auto"): string {
  const q = theme === "auto" ? "" : `?theme=${theme}`;
  return `<iframe src="${origin}/share/${token}/embed${q}" title="Analytics by LogBeam" width="100%" height="460" style="border:0;border-radius:16px" loading="lazy"></iframe>`;
}

export type EmbedTheme = "auto" | "light" | "dark";

/** The embed's `?theme=`: light or dark forces it, anything else follows the visitor's system. */
export function embedTheme(param: string | undefined): EmbedTheme {
  return param === "light" || param === "dark" ? param : "auto";
}
