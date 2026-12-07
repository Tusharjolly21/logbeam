import { avatarSvg } from "@/lib/avatars/svg";

/**
 * GET /api/avatar/<key>: an illustrated face, drawn here from the key (lib/avatars). The key is a
 * hash, so the same URL is always the same picture: cached for a year by browsers and the CDN.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }): Promise<Response> {
  const { key } = await params;
  const svg = avatarSvg(key);
  if (!svg) return new Response(null, { status: 404, headers: { "cache-control": "public, max-age=3600" } });
  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=31536000, immutable",
      // Opened directly, the SVG may not run anything.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
    },
  });
}
