import { ImageResponse } from "next/og";
import { BRAND_COLORS, MARK } from "@/lib/brand/brand";
import { brandIcon } from "@/lib/icons/brands";
import { recapFor } from "@/lib/launches";
import { PLATFORM_INFO } from "@/lib/launches/platforms";
import { recapCard } from "@/lib/launches/share-card";

export const alt = "Launch recap on LogBeam";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/**
 * The link preview of a recap: the LogBeam mark and name, the launch's platform logo and name, and its three
 * biggest numbers on the light paper colour. A recap that is not shared gets the plain LogBeam card.
 */
export default async function RecapImage({ params }: { params: Promise<{ token: string }> }) {
  const recap = await recapFor((await params).token).catch(() => null);
  const card = recap ? recapCard(recap.launch, recap.site, recap.room) : null;
  const brand = recap ? PLATFORM_INFO[recap.launch.platform].brand : null;
  const logo = brand ? brandIcon(brand) : null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, background: BRAND_COLORS.paper, color: BRAND_COLORS.ink, fontFamily: "sans-serif" }}>
        <div style={{ position: "absolute", right: -160, top: -200, width: 620, height: 620, borderRadius: 620, background: logo?.color ?? "#0071e3", opacity: 0.14, filter: "blur(80px)" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <svg width={70} height={32} viewBox={`0 0 ${MARK.width} ${MARK.height}`} fill={BRAND_COLORS.ink}>
            <path d={MARK.path} />
          </svg>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: -1 }}>LogBeam</span>
          <span style={{ fontSize: 26, color: "#86868b", marginLeft: 8 }}>Launch recap</span>
        </div>
        {card ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <div style={{ width: 96, height: 96, borderRadius: 28, background: "#fff", border: "1px solid #e5e5ea", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {logo ? (
                  <svg width={56} height={56} viewBox="0 0 24 24" fill={logo.color ?? BRAND_COLORS.ink}>
                    <path d={logo.path} />
                  </svg>
                ) : (
                  <svg width={52} height={36} viewBox={`0 0 ${MARK.width} ${MARK.height}`} fill="#0071e3">
                    <path d={MARK.path} />
                  </svg>
                )}
              </div>
              <div style={{ display: "flex", flexDirection: "column", maxWidth: 920 }}>
                <span style={{ fontSize: 56, fontWeight: 700, letterSpacing: -2, lineHeight: 1.05 }}>{card.title}</span>
                <span style={{ fontSize: 28, color: "#6e6e73", marginTop: 8 }}>{card.subtitle}</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 20 }}>
              {card.figures.map((f) => (
                <div key={f.label} style={{ display: "flex", flexDirection: "column", flex: 1, background: "#fff", borderRadius: 28, padding: "26px 30px", border: "1px solid #e5e5ea" }}>
                  <span style={{ fontSize: 64, fontWeight: 700, letterSpacing: -2 }}>{f.value}</span>
                  <span style={{ fontSize: 26, color: "#6e6e73", marginTop: 4 }}>{f.label}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <span style={{ fontSize: 60, fontWeight: 700, letterSpacing: -2 }}>Privacy-friendly web analytics</span>
        )}
        <span style={{ fontSize: 24, color: "#86868b" }}>logbeam.io</span>
      </div>
    ),
    size,
  );
}
