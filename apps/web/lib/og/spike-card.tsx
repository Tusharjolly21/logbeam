import { MARK } from "../brand/brand";
import { areaPath, smoothPath } from "../chart";

export const OG_SIZE = { width: 1200, height: 630 } as const;

export interface SpikeCardProps {
  /** Small caps next to the logo: "LAUNCH RECAP", "LIVE STATS". */
  eyebrow: string;
  /** The pill at the top right: a logo (24-unit SVG path) in its colour with a label. */
  badge: { path: string | null; color: string; label: string } | null;
  title: string;
  hero: { value: string; label: string };
  stats: { value: string; label: string }[];
  /** Drawn as a glowing area along the bottom; nothing when empty or all zero. */
  series: number[];
  peak: { index: number; label: string } | null;
  /** The chart's colour, and the glow behind the badge. */
  accent: string;
}

const CHART_H = 210;
const PAD = 24;

/**
 * The share image look: near-black, a glow in the accent colour, the LogBeam mark and name, one giant number, up to
 * three stat pills and the traffic drawn as a glowing curve along the bottom with its peak marked. Plain JSX for
 * next/og (Satori): flexbox only, every element with children sets display flex.
 */
export function SpikeCard({ eyebrow, badge, title, hero, stats, series, peak, accent }: SpikeCardProps) {
  const max = Math.max(0, ...series);
  const pts = max > 0 && series.length > 1 ? series.map((y, i) => ({ x: PAD + (i / (series.length - 1)) * (OG_SIZE.width - 2 * PAD), y: CHART_H - 8 - (y / max) * (CHART_H - 40) })) : [];
  const line = pts.length > 0 ? smoothPath(pts) : "";
  const top = peak && pts[peak.index] ? pts[peak.index]! : null;
  const heroSize = hero.value.length > 6 ? 128 : 160;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#09090b", color: "#fff", fontFamily: "Inter", position: "relative" }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", backgroundImage: `radial-gradient(circle at 88% 0%, ${accent}66 0%, transparent 45%), radial-gradient(circle at 0% 100%, #0071e333 0%, transparent 50%)` }} />
      {line && (
        <svg style={{ position: "absolute", left: 0, bottom: 0 }} width={OG_SIZE.width} height={CHART_H} viewBox={`0 0 ${OG_SIZE.width} ${CHART_H}`}>
          <defs>
            <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity="0.55" />
              <stop offset="100%" stopColor={accent} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath(line, pts, CHART_H)} fill="url(#fill)" />
          <path d={line} fill="none" stroke={accent} strokeOpacity="0.25" strokeWidth="14" />
          <path d={line} fill="none" stroke={accent} strokeWidth="4" />
          {top && <circle cx={top.x} cy={top.y} r="16" fill={accent} fillOpacity="0.3" />}
          {top && <circle cx={top.x} cy={top.y} r="8" fill="#fff" />}
        </svg>
      )}
      {top && peak && (
        <div
          style={{
            position: "absolute",
            top: OG_SIZE.height - CHART_H + top.y - 20,
            ...(top.x > OG_SIZE.width - 320 ? { right: OG_SIZE.width - top.x + 30 } : { left: top.x + 30 }),
            display: "flex",
            padding: "6px 14px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.12)",
            border: "1px solid rgba(255,255,255,0.2)",
            fontSize: 20,
            fontWeight: 500,
          }}
        >
          {peak.label}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", padding: "46px 64px", position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <svg width={(26 * MARK.width) / MARK.height} height={26} viewBox={`0 0 ${MARK.width} ${MARK.height}`} fill="#fff">
              <path d={MARK.path} />
            </svg>
            <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: -0.5 }}>LogBeam</span>
            <span style={{ fontSize: 20, color: "rgba(255,255,255,0.5)", marginLeft: 10, fontWeight: 500, letterSpacing: 2 }}>{eyebrow}</span>
          </div>
          {badge && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 18px 10px 12px", borderRadius: 999, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.14)" }}>
              {badge.path ? (
                <svg width={30} height={30} viewBox="0 0 24 24" fill={badge.color}>
                  <path d={badge.path} />
                </svg>
              ) : (
                <div style={{ width: 14, height: 14, borderRadius: 14, background: badge.color, marginLeft: 6 }} />
              )}
              <span style={{ fontSize: 24, fontWeight: 500 }}>{badge.label}</span>
            </div>
          )}
        </div>
        <span style={{ fontSize: 32, fontWeight: 500, color: "rgba(255,255,255,0.75)", marginTop: 30, maxWidth: 1000 }}>{title}</span>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 6 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: heroSize, fontWeight: 800, letterSpacing: -8, lineHeight: 1 }}>{hero.value}</span>
            <span style={{ fontSize: 30, fontWeight: 500, color: "rgba(255,255,255,0.7)", marginTop: 6 }}>{hero.label}</span>
          </div>
          {stats.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, width: 400 }}>
              {stats.map((s) => (
                <div key={s.label} style={{ display: "flex", alignItems: "baseline", gap: 12, padding: "10px 20px", borderRadius: 18, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)" }}>
                  <span style={{ fontSize: 32, fontWeight: 800 }}>{s.value}</span>
                  <span style={{ fontSize: 22, color: "rgba(255,255,255,0.65)", fontWeight: 500 }}>{s.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
