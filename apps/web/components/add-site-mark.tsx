import type { ReactNode } from "react";
import { countryCenter, orthographic } from "@/lib/geo/world";
import { miniGlobe } from "@/lib/geo/mini-globe";

/** Countries lit in the accent on the little globe: where a first visit might come from. */
const LIT = new Set(["US", "CA", "MX", "BR"]);
const VIEW = { lon: -70, lat: 12 } as const;
const PIN = "US";

/**
 * A dark app-icon tile, the same in light and dark mode (like the LogBeam app icon), with a hairline
 * rim and a faint top sheen. Holds the add-site and status marks.
 */
export function AppTile({ size = 56, children, className = "" }: { size?: number; children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#121214] text-white shadow-[0_1px_2px_rgb(0_0_0/0.25),inset_0_0_0_1px_rgb(255_255_255/0.09),inset_0_1px_0_rgb(255_255_255/0.08)] ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.27 }}
    >
      {children}
    </span>
  );
}

/** A small dotted globe, shaded by depth, the Americas lit in the accent, with a pulsing pin. */
export function MiniGlobe({ size = 40 }: { size?: number }) {
  const r = size / 2 - 1;
  const dots = miniGlobe(VIEW, r, size >= 80 ? 2 : 3);
  const [lon, lat] = countryCenter(PIN) ?? [-98, 39];
  const pin = orthographic(lon, lat, VIEW.lon, VIEW.lat, r);
  const c = size / 2;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden>
      <circle cx={c} cy={c} r={r} fill="rgb(255 255 255 / 0.035)" stroke="rgb(255 255 255 / 0.14)" strokeWidth={0.6} />
      {dots.map((d, i) => {
        const lit = LIT.has(d.country);
        return (
          <circle
            key={i}
            cx={c + d.x}
            cy={c + d.y}
            r={0.45 + 0.4 * d.z}
            fill={lit ? "#0a84ff" : "#fff"}
            opacity={lit ? 0.55 + 0.45 * d.z : 0.18 + 0.55 * d.z}
          />
        );
      })}
      {pin.z > 0 && (
        <g transform={`translate(${c + pin.x} ${c + pin.y})`}>
          <circle r={1.6} fill="#fff" />
          <circle r={1.6} fill="none" stroke="#fff" strokeWidth={0.6} className="mark-ping" />
        </g>
      )}
    </svg>
  );
}

/** The little dotted globe on the dark tile: the add-site mark before a domain is typed. */
export function GlobeTileMark({ size = 60 }: { size?: number }) {
  return (
    <AppTile size={size}>
      <MiniGlobe size={Math.round(size * 0.8)} />
    </AppTile>
  );
}
