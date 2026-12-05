import { siteDomain } from "./resolve";

export interface IconBody {
  bytes: ArrayBuffer;
  contentType: string;
}

const TIMEOUT_MS = 4000;
const MAX_BYTES = 64 * 1024;
const BRAND_SLUG = /^[a-z0-9]{2,40}$/;

/** Where an icon comes from. Hosts are fixed here; only a validated domain or slug is ever put in the path. */
export function iconSource(kind: string, name: string): string | null {
  if (kind === "site") {
    const domain = siteDomain(name);
    return domain
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
      : null;
  }
  if (kind === "brand" && BRAND_SLUG.test(name))
    return `https://cdn.simpleicons.org/${name}`;
  return null;
}

/** Remote icons can be turned off for deployments that must not contact any third party. */
export function remoteIconsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.LOGBEAM_REMOTE_ICONS !== "off";
}

/** Fetches one icon from the icon service, or null when it has none or is slow, large or not an image. */
export async function fetchIcon(
  kind: string,
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IconBody | null> {
  const url = iconSource(kind, name);
  if (!url) return null;
  try {
    const res = await fetchImpl(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "image/*" },
      redirect: "follow",
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (
      !res.ok ||
      !/^image\/(png|svg\+xml|x-icon|vnd\.microsoft\.icon|webp|jpeg)/.test(
        contentType,
      )
    )
      return null;
    const bytes = await res.arrayBuffer();
    return bytes.byteLength > 0 && bytes.byteLength <= MAX_BYTES
      ? { bytes, contentType }
      : null;
  } catch {
    return null;
  }
}
