import { canonicalReferrerHost } from "@logbeam/shared";
import type { Dimension } from "../stats/dimensions";
import { brandForHost, brandForName, type BrandId } from "./brands";

/** Devices that have a drawn glyph (see components/device-glyph.tsx). */
export type DeviceKind = "desktop" | "mobile" | "tablet";

/**
 * The icon a dashboard row gets. Brands and devices ship inside the app. A `site` is any other
 * domain, whose favicon the server may fetch (see fetch.ts); with nothing here a row shows a globe tile.
 */
export type RowIcon =
  | { kind: "brand"; id: BrandId }
  | { kind: "device"; id: DeviceKind }
  | { kind: "site"; name: string };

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

const DEVICES: ReadonlySet<string> = new Set<DeviceKind>(["desktop", "mobile", "tablet"]);

/**
 * Icon for a row of a dimension, or null (the caller then shows a globe tile).
 * `remote` says whether unknown domains may fall back to a fetched favicon.
 */
export function rowIcon(
  dimension: Dimension,
  value: string,
  { remote }: { remote: boolean },
): RowIcon | null {
  switch (dimension) {
    case "source":
    case "ai_source":
    case "utm_source":
    case "hostname": {
      // Source hosts are looked up by the name they are stored under ("com.linkedin.android" is linkedin.com).
      const domain = siteDomain(dimension === "hostname" ? value : canonicalReferrerHost(siteDomain(value) ?? value));
      const id = domain ? brandForHost(domain) : brandForName(value);
      if (id) return { kind: "brand", id };
      return remote && domain ? { kind: "site", name: domain } : null;
    }
    case "browser":
    case "os": {
      const id = brandForName(value);
      return id ? { kind: "brand", id } : null;
    }
    case "device": {
      const kind = value.trim().toLowerCase();
      return DEVICES.has(kind) ? { kind: "device", id: kind as DeviceKind } : null;
    }
    default:
      return null;
  }
}

/** Same-origin URL that serves a site's favicon, so visitors' browsers never contact the icon service themselves. */
export function faviconUrl(domain: string): string {
  return `/api/icons/site/${encodeURIComponent(domain)}`;
}
