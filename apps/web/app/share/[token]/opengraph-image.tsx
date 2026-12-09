import { ImageResponse } from "next/og";
import { ogFonts } from "@/lib/og/fonts";
import { shareImageData } from "@/lib/og/share-image";
import { OG_SIZE, WorldShot, WorldShotEmpty } from "@/lib/og/world-shot";
import { shareLinks } from "@/lib/share-links";
import { getStatsSource } from "@/lib/stats";

export const alt = "Shared analytics on LogBeam";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/**
 * The link preview of a public dashboard: the last 30 days on a dotted globe, holding only the cards the owner shows.
 * A link behind a password, or one that is off, gets the plain LogBeam card and names nothing.
 */
export default async function ShareImage({ params }: { params: Promise<{ token: string }> }) {
  const data = await shareImageData(shareLinks(), getStatsSource(), (await params).token).catch((e) => {
    console.error("share image query failed", e);
    return null;
  });
  const body = data ? <WorldShot data={data} /> : <WorldShotEmpty line="Shared analytics" />;
  return new ImageResponse(body, { ...OG_SIZE, fonts: ogFonts() });
}
