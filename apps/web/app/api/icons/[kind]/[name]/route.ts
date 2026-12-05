import { fetchFavicon, remoteIconsEnabled } from "@/lib/icons/fetch";

/**
 * GET /api/icons/site/<domain>: the favicon of a site that has no bundled logo, fetched by the
 * server so the icon service sees this server and never a visitor's browser, and cached for a week.
 * Answers 404 when there is none (the dashboard then shows a letter tile). Off with LOGBEAM_REMOTE_ICONS=off.
 * Browser, OS, device and well-known site logos are bundled and never come through here.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; name: string }> },
): Promise<Response> {
  const { kind, name } = await params;
  // Short, so a service hiccup does not hide the icon for long.
  const miss = () =>
    new Response(null, {
      status: 404,
      headers: { "cache-control": "public, max-age=300" },
    });
  if (kind !== "site" || !remoteIconsEnabled()) return miss();
  const icon = await fetchFavicon(decodeURIComponent(name));
  if (!icon) return miss();
  return new Response(icon.bytes, {
    headers: {
      "content-type": icon.contentType,
      "cache-control": "public, max-age=604800, stale-while-revalidate=86400",
      // An SVG from a third party must never run script when opened directly.
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
    },
  });
}
