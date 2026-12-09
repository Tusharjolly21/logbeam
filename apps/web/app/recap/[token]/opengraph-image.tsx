import { ImageResponse } from "next/og";
import { recapFor } from "@/lib/launches";
import { recapCard } from "@/lib/launches/share-card";
import { ogFonts } from "@/lib/og/fonts";
import { recapWorld } from "@/lib/og/world-data";
import { OG_SIZE, WorldShot, WorldShotEmpty } from "@/lib/og/world-shot";

export const alt = "Launch recap on LogBeam";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/**
 * The link preview of a recap: a dotted globe with the launch's countries lit, its four numbers, visitors per hour
 * and the top source. A recap that is not shared gets the plain LogBeam card.
 */
export default async function RecapImage({ params }: { params: Promise<{ token: string }> }) {
  const recap = await recapFor((await params).token).catch(() => null);
  const body = recap ? <WorldShot data={recapWorld(recapCard(recap.launch, recap.site, recap.room))} /> : <WorldShotEmpty line="Privacy-friendly web analytics" />;
  return new ImageResponse(body, { ...OG_SIZE, fonts: ogFonts() });
}
