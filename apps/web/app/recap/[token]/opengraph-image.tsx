import { ImageResponse } from "next/og";
import { brandIcon } from "@/lib/icons/brands";
import { recapFor } from "@/lib/launches";
import { PLATFORM_INFO } from "@/lib/launches/platforms";
import { recapCard } from "@/lib/launches/share-card";
import { ogFonts } from "@/lib/og/fonts";
import { OG_SIZE, SpikeCard } from "@/lib/og/spike-card";

export const alt = "Launch recap on LogBeam";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const ACCENT = "#0a84ff";

/**
 * The link preview of a recap: the launch's headline number, its best three stats and the hourly spike in the
 * platform's colour, under the LogBeam mark. A recap that is not shared gets a plain LogBeam card.
 */
export default async function RecapImage({ params }: { params: Promise<{ token: string }> }) {
  const recap = await recapFor((await params).token).catch(() => null);
  if (!recap) {
    return new ImageResponse(
      <SpikeCard eyebrow="LAUNCH RECAP" badge={null} title="Privacy-friendly web analytics" hero={{ value: "LogBeam", label: "logbeam.io" }} stats={[]} series={[]} peak={null} accent={ACCENT} />,
      { ...OG_SIZE, fonts: ogFonts() },
    );
  }
  const card = recapCard(recap.launch, recap.site, recap.room);
  const info = PLATFORM_INFO[recap.launch.platform];
  const logo = info.brand ? brandIcon(info.brand) : null;
  const accent = logo?.color ?? ACCENT;
  return new ImageResponse(
    <SpikeCard
      eyebrow="LAUNCH RECAP"
      badge={recap.launch.platform === "other" ? { path: null, color: accent, label: recap.site.domain } : { path: logo?.path ?? null, color: logo?.color ?? "#fff", label: info.name }}
      title={card.title}
      hero={card.hero}
      stats={card.stats}
      series={card.series}
      peak={card.peak}
      accent={accent}
    />,
    { ...OG_SIZE, fonts: ogFonts() },
  );
}
