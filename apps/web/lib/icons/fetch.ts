import { siteDomain } from "./resolve";

export interface IconBody {
  bytes: ArrayBuffer;
  contentType: string;
}

const TIMEOUT_MS = 4000;
const MAX_BYTES = 64 * 1024;

/** Where a favicon comes from. The host is fixed here; only a validated domain is ever put in the URL. */
export function faviconSource(name: string): string | null {
  const domain = siteDomain(name);
  return domain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
    : null;
}

/** Remote favicons can be turned off for deployments that must not contact any third party. */
export function remoteIconsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.LOGBEAM_REMOTE_ICONS !== "off";
}

/** Fetches one favicon, or null when there is none or the service is slow, large or not answering with an image. */
export async function fetchFavicon(
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IconBody | null> {
  const url = faviconSource(name);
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
