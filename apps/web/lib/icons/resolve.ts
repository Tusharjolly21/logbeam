import type { Dimension } from "../stats/dimensions";

/** Which remote icon a row label should show. Only ever a site's domain or a name from the allowlist below. */
export type IconTarget =
  | { kind: "site"; name: string }
  | { kind: "brand"; name: string };

/** Browser and OS names the dashboard shows, mapped to the Simple Icons slug that draws them. */
export const BRAND_SLUGS: Readonly<Record<string, string>> = {
  chrome: "googlechrome",
  safari: "safari",
  firefox: "firefoxbrowser",
  edge: "microsoftedge",
  opera: "opera",
  brave: "brave",
  "samsung internet": "samsung",
  windows: "windows",
  macos: "apple",
  ios: "apple",
  android: "android",
  linux: "linux",
  chromeos: "googlechrome",
};

const DOMAIN =
  /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

/** "https://www.Google.com/search" -> "google.com"; null when it is not a plain domain name. */
export function siteDomain(raw: string): string | null {
  const host =
    raw
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split(/[/?#:]/)[0] ?? "";
  return DOMAIN.test(host) ? host : null;
}

/** The slug for a browser or OS name, or null for one we have no logo for. */
export function brandSlug(name: string): string | null {
  return BRAND_SLUGS[name.trim().toLowerCase()] ?? null;
}

/** Remote icon for a row of a dimension, or null (the caller then shows a letter tile). */
export function iconTarget(
  dimension: Dimension,
  value: string,
): IconTarget | null {
  switch (dimension) {
    case "source":
    case "ai_source":
    case "utm_source":
    case "hostname": {
      const domain = siteDomain(value);
      return domain ? { kind: "site", name: domain } : null;
    }
    case "browser":
    case "os": {
      const slug = brandSlug(value);
      return slug ? { kind: "brand", name: slug } : null;
    }
    default:
      return null;
  }
}

/** Same-origin URL that serves the icon, so visitors' browsers never contact the icon service themselves. */
export function iconUrl(target: IconTarget): string {
  return `/api/icons/${target.kind}/${encodeURIComponent(target.name)}`;
}
