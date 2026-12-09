import { MARK } from "../brand/brand";
import { WORLD_SAMPLE } from "../marketing/content";
import { globeDotLayers } from "./globe-dots";
import { OG_SIZE } from "./spike-card";

export interface PageCardProps {
  /** Small line above the title, such as "Install guide" or "Compare". */
  eyebrow: string;
  /** The page's headline. Two lines at most. */
  title: string;
  /** A second line in grey, like the landing page's two-tone headline. */
  subtitle?: string;
  /** A product or framework logo (24-unit SVG path) shown in a pill at the top right. */
  badge?: { path: string; color: string; label: string } | null;
}

const PAPER = "#0f0f10";
const LAND = "#5b5b60";
const LIT = "#0a84ff";

const lit = new Set(WORLD_SAMPLE.slice(0, 6).map((c) => c.country));
const SPHERE = { cx: OG_SIZE.width / 2, cy: OG_SIZE.height + 400, r: 720 } as const;
const GLOBE = globeDotLayers({ cx: SPHERE.cx, cy: SPHERE.cy, radius: SPHERE.r, lon: 5, lat: 5, lit, width: OG_SIZE.width, height: OG_SIZE.height });

/**
 * The share image of a public page: near-black like the dark landing page, the LogBeam mark and name, an
 * eyebrow, the page's headline in two tones, and the dotted globe rising from the bottom edge like the hero.
 * Flat colours only: no glow, no gradient, no app window. Plain JSX for next/og (Satori).
 */
export function PageCard({ eyebrow, title, subtitle, badge }: PageCardProps) {
  const size = title.length + (subtitle?.length ?? 0) > 70 ? 58 : 68;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: PAPER, color: "#fff", fontFamily: "Inter", position: "relative" }}>
      <svg style={{ position: "absolute", left: 0, top: 0 }} width={OG_SIZE.width} height={OG_SIZE.height} viewBox={`0 0 ${OG_SIZE.width} ${OG_SIZE.height}`}>
        <circle cx={SPHERE.cx} cy={SPHERE.cy} r={SPHERE.r} fill="#141416" stroke="#26262a" strokeWidth={2} />
        {GLOBE.map((l, i) => (
          <path key={i} d={l.d} stroke={l.lit ? LIT : LAND} strokeOpacity={l.opacity} strokeWidth={l.size} strokeLinecap="round" fill="none" />
        ))}
      </svg>
      <div style={{ display: "flex", flexDirection: "column", padding: "56px 72px", position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <svg width={(28 * MARK.width) / MARK.height} height={28} viewBox={`0 0 ${MARK.width} ${MARK.height}`} fill="#fff">
              <path d={MARK.path} />
            </svg>
            <span style={{ fontSize: 32, fontWeight: 700, letterSpacing: -0.5 }}>LogBeam</span>
          </div>
          {badge && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 20px 10px 14px", borderRadius: 999, background: "#1c1c1f", border: "1px solid #2c2c30" }}>
              <svg width={28} height={28} viewBox="0 0 24 24" fill={badge.color}>
                <path d={badge.path} />
              </svg>
              <span style={{ fontSize: 24, fontWeight: 500 }}>{badge.label}</span>
            </div>
          )}
        </div>
        <span style={{ fontSize: 26, fontWeight: 500, color: "#a1a1a6", marginTop: 64 }}>{eyebrow}</span>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 14, maxWidth: 1000, fontSize: size, fontWeight: 500, letterSpacing: -2.5, lineHeight: 1.08 }}>
          <span>{title}</span>
          {subtitle && <span style={{ color: "#8e8e93" }}>{subtitle}</span>}
        </div>
      </div>
    </div>
  );
}
