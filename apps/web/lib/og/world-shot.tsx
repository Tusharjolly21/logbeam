import type { ComponentType, SVGProps } from "react";
import { ArrowUpIcon, BounceIcon, ClockIcon, EyeIcon, GlobeIcon, LinkIcon, PeopleIcon, RocketIcon, TargetIcon } from "@/components/icons";
import { MARK } from "../brand/brand";
import { brandIcon } from "../icons/brands";
import { dottedGlobeDataUrl, pinPosition, viewForPins } from "./globe-svg";
import { OG_SIZE } from "./size";
import type { ShotIcon, WorldShotData } from "./world-data";

export { OG_SIZE };

/** One dark palette: the share images stand out in light and dark feeds alike. */
const P = { page: "#0b0b0c", panel: "#141415", line: "#262629", text: "#f5f5f7", muted: "#8e8e93", blue: "#0a84ff", bar: "#1d3a5e", tile: "#232326" } as const;

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
const ICONS: Record<ShotIcon, Icon> = { visitors: PeopleIcon, pace: ArrowUpIcon, pageviews: EyeIcon, goal: TargetIcon, bounce: BounceIcon, duration: ClockIcon, link: LinkIcon };

const R = 300;
/** Where the globe's square sits: off the right and bottom edges, so only its top left shows. */
const GLOBE = { left: 556, top: 44 };
/** Labels to the right of a pin past this x would run off the image, so they go to its left. */
const FLIP_AT = 990;
const LABEL_H = 38;
const MINI = { width: 520, height: 54 };

/** A logo on a 24-unit canvas; brands without a colour take the text colour. */
function Logo({ id, size }: { id: Parameters<typeof brandIcon>[0]; size: number }) {
  const logo = brandIcon(id);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d={logo.path} fill={logo.color ?? P.text} />
    </svg>
  );
}

function Mark({ height }: { height: number }) {
  return (
    <svg width={(MARK.width / MARK.height) * height} height={height} viewBox={`0 0 ${MARK.width} ${MARK.height}`}>
      <path d={MARK.path} fill={P.text} />
    </svg>
  );
}

/**
 * Puts a label beside each pin: to its right, or to its left near the edge, and lower down when it would sit on a
 * label already placed (pins of neighbouring countries are close together).
 */
export function placeLabels<T extends { x: number; y: number }>(pins: readonly T[]): (T & { flip: boolean })[] {
  const out: (T & { flip: boolean })[] = [];
  for (const pin of pins) {
    const flip = pin.x > FLIP_AT;
    let y = pin.y;
    const clash = () => out.some((o) => o.flip === flip && Math.abs(o.y - y) < LABEL_H && Math.abs(o.x - pin.x) < 200);
    while (clash()) y += LABEL_H;
    out.push({ ...pin, y, flip });
  }
  return out;
}

function MiniBars({ bars }: { bars: NonNullable<WorldShotData["bars"]> }) {
  const n = Math.max(1, bars.values.length);
  const max = Math.max(1, ...bars.values);
  const slot = MINI.width / n;
  const w = Math.max(3, slot * 0.55);
  return (
    <div style={{ display: "flex", flexDirection: "column", marginTop: 22 }}>
      <svg width={MINI.width} height={MINI.height} viewBox={`0 0 ${MINI.width} ${MINI.height}`}>
        {bars.values.map((v, i) => {
          const bh = Math.max(2, (v / max) * MINI.height);
          return <rect key={i} x={i * slot + (slot - w) / 2} y={MINI.height - bh} width={w} height={bh} rx={Math.min(2, w / 2)} fill={bars.peak === i ? P.blue : P.bar} />;
        })}
      </svg>
      <span style={{ fontSize: 13, color: P.muted, marginTop: 8 }}>{bars.caption}</span>
    </div>
  );
}

/**
 * The share image: a large dotted globe running off the right edge with the countries lit and the top three
 * labelled, and on the left the LogBeam mark, the title, up to four numbers, a strip of bars and the top source.
 * Inter at two weights, line icons, real logos, one accent. Plain JSX for next/og (Satori): flexbox only, every
 * element with children sets display flex.
 */
export function WorldShot({ data }: { data: WorldShotData }) {
  const pins = data.countries.map((c) => ({ country: c.code, weight: c.visitors }));
  // Lean the view east of the pins' middle: the globe is cut off on the right, and its left side sits by the numbers.
  const middle = viewForPins(pins, 24);
  const view = { lon: middle.lon + 12, lat: middle.lat };
  const labels = placeLabels(
    data.countries.slice(0, 3).flatMap((c) => {
      const at = pinPosition(c.code, view, R);
      return at && GLOBE.top + at.y < 560 ? [{ c, x: GLOBE.left + at.x, y: GLOBE.top + at.y }] : [];
    }),
  );
  const size = R * 2 + Math.ceil(R * 0.08) * 2;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: P.page, fontFamily: "Inter", color: P.text }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img */}
      <img src={dottedGlobeDataUrl({ radius: R, pins, view, colors: { land: P.muted, accent: P.blue, edge: P.line }, rings: 3 })} width={size} height={size} alt="" style={{ position: "absolute", left: GLOBE.left, top: GLOBE.top }} />
      {labels.map(({ c, x, y, flip }) => (
        <div
          key={c.code}
          style={{
            position: "absolute",
            ...(flip ? { right: OG_SIZE.width - x + 14 } : { left: x + 14 }),
            top: y - 18,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 11px",
            borderRadius: 10,
            background: P.panel,
            border: `1px solid ${P.line}`,
            fontSize: 15,
          }}
        >
          <span>{c.name}</span>
          <span style={{ color: P.muted }}>{c.share}</span>
        </div>
      ))}

      <div style={{ position: "absolute", left: 64, top: 56, width: 520, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 10, fontSize: 18 }}>
          <Mark height={15} />
          <span style={{ fontWeight: 500, lineHeight: 1 }}>LogBeam</span>
          <span style={{ color: P.muted, lineHeight: 1, marginLeft: 6 }}>{data.eyebrow}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 36 }}>
          <div style={{ display: "flex", width: 40, height: 40, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: 10, background: P.tile, border: `1px solid ${P.line}` }}>
            {data.mark === "rocket" ? <RocketIcon width={20} height={20} stroke={P.text} /> : data.mark === "globe" ? <GlobeIcon width={20} height={20} stroke={P.text} /> : <Logo id={data.mark} size={22} />}
          </div>
          <span style={{ fontSize: 30, fontWeight: 500, letterSpacing: "-0.02em" }}>{data.title}</span>
        </div>
        <span style={{ fontSize: 16, color: P.muted, marginTop: 10 }}>{data.subtitle}</span>

        {data.stats.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", marginTop: 24, background: P.panel, border: `1px solid ${P.line}`, borderRadius: 16 }}>
            {data.stats.map((s, i) => {
              const I = ICONS[s.icon];
              return (
                <div
                  key={s.label}
                  style={{
                    width: "50%",
                    display: "flex",
                    flexDirection: "column",
                    padding: "18px 22px",
                    borderLeft: i % 2 === 1 ? `1px solid ${P.line}` : "none",
                    borderTop: i >= 2 ? `1px solid ${P.line}` : "none",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: P.muted }}>
                    {s.brand ? <Logo id={s.brand} size={14} /> : <I width={15} height={15} stroke={P.muted} />}
                    <span>{s.label}</span>
                  </div>
                  <span style={{ fontSize: 34, fontWeight: 500, letterSpacing: "-0.02em", marginTop: 8, lineHeight: 1 }}>{s.value}</span>
                  <span style={{ fontSize: 13, color: P.muted, marginTop: 8 }}>{s.note}</span>
                </div>
              );
            })}
          </div>
        )}

        {data.bars && <MiniBars bars={data.bars} />}

        {data.lead && (
          <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 16, fontSize: 15, color: P.muted }}>
            <span>Mostly from</span>
            {data.lead.brand ? <Logo id={data.lead.brand} size={15} /> : <GlobeIcon width={15} height={15} stroke={P.muted} />}
            <span style={{ color: P.text }}>{data.lead.label}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** For a link that is not shared, or protected: the LogBeam lockup and the globe, naming nothing. */
export function WorldShotEmpty({ line }: { line: string }) {
  const size = R * 2 + Math.ceil(R * 0.08) * 2;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: P.page, fontFamily: "Inter", color: P.text }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img */}
      <img src={dottedGlobeDataUrl({ radius: R, pins: [], view: { lon: 0, lat: 24 }, colors: { land: P.muted, accent: P.blue, edge: P.line } })} width={size} height={size} alt="" style={{ position: "absolute", left: GLOBE.left, top: GLOBE.top }} />
      <div style={{ position: "absolute", left: 64, top: 220, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 16 }}>
          <Mark height={34} />
          <span style={{ fontSize: 48, fontWeight: 500, letterSpacing: "-0.02em", lineHeight: 1 }}>LogBeam</span>
        </div>
        <span style={{ fontSize: 22, color: P.muted }}>{line}</span>
      </div>
    </div>
  );
}
