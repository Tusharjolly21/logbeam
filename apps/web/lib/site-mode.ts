/*
 * What a site's tracking mode means, in plain words, in one place: the add-site form, the mode row on the setup pages,
 * site settings and the install panel all read it from here, so "Private" and "Product" are defined the same way
 * wherever someone meets them.
 */

export type SiteMode = "private" | "product";

export interface ModeInfo {
  mode: SiteMode;
  /** The product's name for it: "Private mode". */
  name: string;
  /** What it gets you, in two or three words: "Visits only". */
  plain: string;
  /** One sentence: what it does and what it needs. */
  summary: string;
  /** What you see with it. */
  gets: readonly string[];
  /** What it can't do, or what it asks of you. */
  caveat: string;
}

export const MODE_INFO: Readonly<Record<SiteMode, ModeInfo>> = {
  private: {
    mode: "private",
    name: "Private mode",
    plain: "Visits only",
    summary: "Counts visits without cookies or anything stored in the browser, so no consent banner is needed.",
    gets: ["Page views, sources, countries and devices", "No cookies, nothing stored, no consent banner"],
    caveat: "Can't tell who a visitor is, or which visits led to a sign-up or a sale.",
  },
  product: {
    mode: "product",
    name: "Product mode",
    plain: "Visits and people",
    summary: "Remembers each browser with a random id, so visits join up with signed-in users and sales.",
    gets: ["Everything in Private mode", "Signed-in users, returning visitors, and which visits led to each sale"],
    caveat: "Keeps one random id in the browser. In the EU and UK you may need to ask for consent.",
  },
};

export function siteMode(mode: string): SiteMode {
  return mode === "product" ? "product" : "private";
}

export function modeInfo(mode: string): ModeInfo {
  return MODE_INFO[siteMode(mode)];
}

/** "Product mode · visits and people", for a label next to the key. */
export function modeLabel(mode: string): string {
  const info = modeInfo(mode);
  return `${info.name} · ${info.plain.toLowerCase()}`;
}
