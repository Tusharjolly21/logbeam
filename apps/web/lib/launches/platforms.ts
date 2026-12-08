import type { BrandId } from "../icons/brands";
import type { Platform } from "./types";

export interface PlatformInfo {
  name: string;
  /** Referrer hosts (and their subdomains) its visitors arrive from. */
  hosts: readonly string[];
  /** Bundled logo; "other" shows the rocket line icon. */
  brand: BrandId | null;
  /** Default launch name, e.g. "Product Hunt launch". */
  defaultName: string;
}

export const PLATFORM_INFO: Record<Platform, PlatformInfo> = {
  producthunt: { name: "Product Hunt", hosts: ["producthunt.com"], brand: "producthunt", defaultName: "Product Hunt launch" },
  hackernews: { name: "Hacker News", hosts: ["news.ycombinator.com"], brand: "hackernews", defaultName: "Show HN" },
  x: { name: "X", hosts: ["x.com", "t.co", "twitter.com"], brand: "x", defaultName: "Launch on X" },
  reddit: { name: "Reddit", hosts: ["reddit.com", "redd.it"], brand: "reddit", defaultName: "Reddit launch" },
  linkedin: { name: "LinkedIn", hosts: ["linkedin.com", "lnkd.in"], brand: "linkedin", defaultName: "LinkedIn launch" },
  other: { name: "Somewhere else", hosts: [], brand: null, defaultName: "Launch" },
};

/** Whether a referrer host belongs to the platform (the host itself or a subdomain). */
export function isPlatformHost(platform: Platform, host: string): boolean {
  const h = host.toLowerCase();
  return PLATFORM_INFO[platform].hosts.some((x) => h === x || h.endsWith(`.${x}`));
}
