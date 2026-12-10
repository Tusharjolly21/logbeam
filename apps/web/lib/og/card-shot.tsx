import type { ComponentType, ReactNode, SVGProps } from "react";
import { CHANNEL_ICONS } from "@/components/channel-glyph";
import { ChartIcon, CoinIcon, FileIcon, FunnelIcon, GlobeIcon, LinkIcon, LockIcon, MonitorIcon, PhoneIcon, PulseIcon, ReturnIcon, TabletIcon, TargetIcon } from "@/components/icons";
import { MARK } from "../brand/brand";
import { brandIcon, type BrandId } from "../icons/brands";
import type { DeviceKind } from "../icons/resolve";
import type { CardShot, MarkRef, SectionIcon, ShotHero, ShotRow } from "../share-card/model";
import type { ShotImages } from "../share-card/images";
import { SHARE_SIZES, type ShareSize } from "../share-card/options";
import { dottedGlobeDataUrl, pinPosition, viewForPins } from "./globe-svg";

/**
 * The share image of one dashboard card, in the "world shot" style: a plain sentence and the top rows on one side,
 * one big calm visual running off the edge on the other (the dotted globe, logo tiles, device outlines, a browser
 * window, the visitors chart). Dark, Inter at two weights, line icons, real logos, one blue accent.
 *
 * Plain JSX for next/og (Satori): flexbox only, and every element with more than one child sets display flex.
 */

const P = { page: "#0b0b0c", panel: "#141415", line: "#262629", text: "#f5f5f7", muted: "#8e8e93", faint: "#5c5c61", blue: "#0a84ff", track: "#1c1c1f", fill: "#2a4466", bar: "#1d3a5e", tile: "#1a1a1c" } as const;

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
const SECTION_ICONS: Record<SectionIcon, Icon> = { chart: ChartIcon, file: FileIcon, link: LinkIcon, monitor: MonitorIcon, globe: GlobeIcon, pulse: PulseIcon, coin: CoinIcon, target: TargetIcon, funnel: FunnelIcon, return: ReturnIcon };
const DEVICE_ICONS: Record<DeviceKind, Icon> = { desktop: MonitorIcon, mobile: PhoneIcon, tablet: TabletIcon };

/** A colour too dark to see on the dark page (X, GitHub) is drawn in the text colour. */
function onDark(color: string | null): string {
  if (!color) return P.text;
  const n = Number.parseInt(color.replace("#", ""), 16);
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum < 0.25 ? P.text : color;
}

function BrandMark({ id, size, images }: { id: BrandId; size: number; images: ShotImages }) {
  const art = images.art.get(id);
  // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img
  if (art) return <img src={art} width={size} height={size} alt="" />;
  const logo = brandIcon(id);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d={logo.path} fill={onDark(logo.color)} />
    </svg>
  );
}

/** A row's mark at a size: a logo, a favicon, a device or channel outline, or a globe for direct and unknown sites. */
function RowMark({ mark, size, images, stroke = P.muted }: { mark: MarkRef; size: number; images: ShotImages; stroke?: string }) {
  switch (mark.kind) {
    case "brand":
      return <BrandMark id={mark.id} size={size} images={images} />;
    case "site": {
      const src = images.favicons.get(mark.domain);
      // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img
      return src ? <img src={src} width={size} height={size} alt="" style={{ borderRadius: size * 0.2 }} /> : <GlobeIcon width={size} height={size} stroke={stroke} />;
    }
    case "device": {
      const I = DEVICE_ICONS[mark.id];
      return <I width={size} height={size} stroke={stroke} />;
    }
    case "channel": {
      const I = CHANNEL_ICONS[mark.id];
      return <I width={size} height={size} stroke={stroke} />;
    }
    case "direct":
      return <GlobeIcon width={size} height={size} stroke={stroke} />;
  }
}

function LogBeamMark({ height, color = P.text }: { height: number; color?: string }) {
  return (
    <svg width={(MARK.width / MARK.height) * height} height={height} viewBox={`0 0 ${MARK.width} ${MARK.height}`}>
      <path d={MARK.path} fill={color} />
    </svg>
  );
}

function SiteMark({ shot, images, size }: { shot: CardShot; images: ShotImages; size: number }) {
  if (images.site.brand) return <BrandMark id={images.site.brand} size={size} images={images} />;
  // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img
  if (images.site.favicon) return <img src={images.site.favicon} width={size} height={size} alt="" style={{ borderRadius: size * 0.2 }} />;
  return <GlobeIcon width={size} height={size} stroke={P.muted} />;
}

/** "LogBeam / [icon] nexus-ui.com": who made the picture, and of which site. */
function Brandline({ shot, images }: { shot: CardShot; images: ShotImages }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 18 }}>
      <LogBeamMark height={14} />
      <span style={{ fontWeight: 500 }}>LogBeam</span>
      <span style={{ color: P.faint, marginLeft: 4, marginRight: 4 }}>/</span>
      <SiteMark shot={shot} images={images} size={17} />
      <span style={{ color: P.muted }}>{shot.site.domain}</span>
    </div>
  );
}

/** "[icon] Locations · Countries · Last 30 days"; a live count leads with a blue dot instead of the icon. */
function Eyebrow({ shot }: { shot: CardShot }) {
  const I = SECTION_ICONS[shot.section.icon];
  const words = [shot.section.title, shot.section.tab, shot.range].filter(Boolean).join(" · ");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, color: P.muted }}>
      {shot.live ? (
        <div style={{ display: "flex", width: 15, height: 15, alignItems: "center", justifyContent: "center", borderRadius: 8, background: "rgba(10,132,255,0.22)" }}>
          <div style={{ display: "flex", width: 7, height: 7, borderRadius: 4, background: P.blue }} />
        </div>
      ) : (
        <I width={15} height={15} stroke={P.muted} />
      )}
      <span>{words}</span>
    </div>
  );
}

/** Bar rows as the app draws them: a full-width track, a fill by size, the mark and label inside, the share right. */
function Rows({ rows, width, images, rowH = 38, font = 15 }: { rows: readonly ShotRow[]; width: number; images: ShotImages; rowH?: number; font?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, width }}>
      {rows.map((r) => (
        <div key={r.key} style={{ display: "flex", position: "relative", height: rowH, alignItems: "center", borderRadius: 10, background: P.track }}>
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: Math.max(10, r.bar * (width - (r.value ? 170 : 90))), borderRadius: 10, background: P.fill }} />
          <div style={{ display: "flex", alignItems: "center", gap: 10, paddingLeft: 14, fontSize: font, flexGrow: 1, minWidth: 0 }}>
            {r.mark && <RowMark mark={r.mark} size={Math.round(font * 1.15)} images={images} />}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: width - 150 }}>{r.label}</span>
          </div>
          <div style={{ display: "flex", gap: 10, paddingRight: 14, fontSize: font }}>
            {r.value && <span style={{ color: P.text }}>{r.value}</span>}
            <span style={{ color: P.muted }}>{r.share}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** The words: brand line, eyebrow, headline and the line under it. */
function Words({ shot, images, width, headline }: { shot: CardShot; images: ShotImages; width: number; headline: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width }}>
      <Brandline shot={shot} images={images} />
      <div style={{ display: "flex", marginTop: headline > 44 ? 56 : 40 }}>
        <Eyebrow shot={shot} />
      </div>
      <span style={{ fontSize: headline, fontWeight: 500, letterSpacing: "-0.025em", lineHeight: 1.12, marginTop: 12 }}>{shot.headline}</span>
      <span style={{ fontSize: headline > 44 ? 20 : 17, color: P.muted, marginTop: 12, lineHeight: 1.35 }}>{shot.sub}</span>
    </div>
  );
}

/* ---------------------------------------------------------------- heroes */

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The dotted globe, big, with the busiest countries lit and the top three labelled. */
function GlobeHero({ shot, box, radius, lean }: { shot: CardShot; box: Box; radius: number; lean: number }) {
  if (shot.hero.kind !== "globe") return null;
  const pins = shot.hero.pins;
  const middle = viewForPins(pins, 24);
  const view = { lon: middle.lon + lean, lat: middle.lat };
  const size = radius * 2 + Math.ceil(radius * 0.08) * 2;
  const right = box.left + box.width;
  const labels: { code: string; x: number; y: number; text: string; share: string }[] = [];
  for (const pin of pins.slice(0, 3)) {
    const at = pinPosition(pin.country, view, radius);
    if (!at) continue;
    const x = box.left + at.x;
    let y = box.top + at.y;
    // Neighbouring countries sit close together: drop a label below one already placed.
    while (labels.some((l) => Math.abs(l.y - y) < 38 && Math.abs(l.x - x) < 220)) y += 38;
    if (y > box.top + box.height - 30) continue;
    labels.push({ code: pin.country, x, y, text: pin.label, share: pin.share });
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img */}
      <img src={dottedGlobeDataUrl({ radius, pins: pins.map(({ country, weight }) => ({ country, weight })), view, colors: { land: P.muted, accent: P.blue, edge: P.line }, rings: 3 })} width={size} height={size} alt="" style={{ position: "absolute", left: box.left, top: box.top }} />
      {labels.map((l) => {
        const w = (l.text.length + l.share.length) * 8.6 + 34;
        const flip = l.x + 14 + w > right - 16;
        return (
          <div
            key={l.code}
            style={{ position: "absolute", left: flip ? l.x - 14 - w : l.x + 14, top: l.y - 18, display: "flex", gap: 8, padding: "6px 11px", borderRadius: 10, background: P.panel, border: `1px solid ${P.line}`, fontSize: 15 }}
          >
            <span>{l.text}</span>
            <span style={{ color: P.muted }}>{l.share}</span>
          </div>
        );
      })}
    </>
  );
}

/** Spots for logo tiles, as fractions of the hero box: biggest first, the last ones running off the edge. */
const TILE_SPOTS = [
  { x: 0.0, y: 0.1, s: 1 },
  { x: 0.5, y: 0.0, s: 0.7 },
  { x: 0.8, y: 0.3, s: 0.6 },
  { x: 0.5, y: 0.46, s: 0.58 },
  { x: 0.06, y: 0.7, s: 0.54 },
  { x: 0.82, y: 0.78, s: 0.46 },
] as const;

/** Each source's logo on its own quiet tile, the busiest biggest, with its share under it. */
function LogoTiles({ shot, box, unit, images }: { shot: CardShot; box: Box; unit: number; images: ShotImages }) {
  return (
    <>
      {shot.rows.slice(0, TILE_SPOTS.length).map((r, i) => {
        const spot = TILE_SPOTS[i]!;
        const s = Math.round(unit * spot.s);
        return (
          <div key={r.key} style={{ position: "absolute", left: box.left + spot.x * box.width, top: box.top + spot.y * box.height, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", width: s, height: s, alignItems: "center", justifyContent: "center", borderRadius: s * 0.24, background: P.tile, border: `1px solid ${P.line}` }}>
              {r.mark ? <RowMark mark={r.mark} size={Math.round(s * 0.42)} images={images} stroke={P.text} /> : <LinkIcon width={Math.round(s * 0.36)} height={Math.round(s * 0.36)} stroke={P.text} />}
            </div>
            <span style={{ fontSize: 14, color: P.muted, maxWidth: s + 80, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{`${r.label} · ${r.share}`}</span>
          </div>
        );
      })}
    </>
  );
}

/** Desktop, phone and tablet (or the top browsers and systems) as large outlines, sized by their share. */
function DeviceHero({ shot, box, images }: { shot: CardShot; box: Box; images: ShotImages }) {
  const rows = shot.rows.filter((r) => r.key !== "").slice(0, 3);
  const unit = Math.min(box.width / 3.1, box.height * 0.62);
  return (
    <div style={{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height, display: "flex", alignItems: "flex-end", gap: unit * 0.12 }}>
      {rows.map((r, i) => {
        const s = Math.round(unit * (i === 0 ? 1 : 0.72 - i * 0.06));
        return (
          <div key={r.key} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
            <div style={{ display: "flex", width: s, height: s, alignItems: "center", justifyContent: "center", borderRadius: s * 0.22, background: P.tile, border: `1px solid ${P.line}` }}>
              {r.mark ? <RowMark mark={r.mark} size={Math.round(s * 0.5)} images={images} stroke={i === 0 ? P.text : P.muted} /> : <MonitorIcon width={s * 0.5} height={s * 0.5} stroke={P.muted} />}
            </div>
            <div style={{ display: "flex", gap: 8, fontSize: i === 0 ? 22 : 17 }}>
              <span>{r.label}</span>
              <span style={{ color: P.muted }}>{r.share}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A browser window cut off by the edge: the top page in the address bar, the page as quiet blocks, its share on a chip. */
function PageHero({ shot, box }: { shot: CardShot; box: Box }) {
  const top = shot.rows[0];
  const path = top ? (top.label === "Home page" ? "/" : top.label) : "/";
  const block = (w: number, h: number, mt = 14, c: string = P.track) => <div style={{ display: "flex", width: w, height: h, borderRadius: 8, background: c, marginTop: mt }} />;
  return (
    <div style={{ position: "absolute", left: box.left, top: box.top, width: box.width + 200, height: box.height + 200, display: "flex", flexDirection: "column", borderRadius: 22, background: P.panel, border: `1px solid ${P.line}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "16px 20px", borderBottom: `1px solid ${P.line}` }}>
        <div style={{ display: "flex", gap: 8 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", width: 11, height: 11, borderRadius: 6, background: P.line }} />
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderRadius: 10, background: P.track, fontSize: 15, width: box.width * 0.78 }}>
          <LockIcon width={13} height={13} stroke={P.muted} />
          <span style={{ color: P.muted }}>{shot.site.domain}</span>
          <span style={{ color: P.text, marginLeft: -8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{path}</span>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", padding: 32 }}>
        {block(box.width * 0.42, 22, 0, P.line)}
        {block(box.width * 0.66, 12, 18)}
        {block(box.width * 0.58, 12, 10)}
        <div style={{ display: "flex", gap: 16, marginTop: 28 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", width: box.width * 0.27, height: box.height * 0.32, borderRadius: 14, background: P.track }} />
          ))}
        </div>
        {block(box.width * 0.7, 12, 26)}
        {block(box.width * 0.5, 12, 10)}
      </div>
      {top && (
        <div style={{ position: "absolute", left: box.width * 0.36, top: box.height * 0.44, display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderRadius: 14, background: P.page, border: `1px solid ${P.line}`, fontSize: 17 }}>
          <div style={{ display: "flex", width: 8, height: 8, borderRadius: 4, background: P.blue }} />
          <span>{`${top.share} of views`}</span>
          {shot.rows[1] && <span style={{ color: P.muted }}>{`next ${shot.rows[1].label === "Home page" ? "/" : shot.rows[1].label}`}</span>}
        </div>
      )}
    </div>
  );
}

/** Visitors per day as tall bars running off the edge, the busiest one blue, with the caption under them. */
function ChartHero({ shot, box }: { shot: CardShot; box: Box }) {
  if (shot.hero.kind !== "chart") return null;
  const { values, peak, caption } = shot.hero;
  const n = Math.max(1, values.length);
  const max = Math.max(1, ...values);
  const h = box.height - 40;
  const slot = box.width / n;
  const w = Math.max(3, slot * 0.62);
  return (
    <div style={{ position: "absolute", left: box.left, top: box.top, display: "flex", flexDirection: "column" }}>
      <svg width={box.width} height={h} viewBox={`0 0 ${box.width} ${h}`}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={box.width} y1={h * f} y2={h * f} stroke={P.line} strokeDasharray="3 5" />
        ))}
        {values.map((v, i) => {
          const bh = Math.max(3, (v / max) * (h - 8));
          return <rect key={i} x={i * slot + (slot - w) / 2} y={h - bh} width={w} height={bh} rx={Math.min(4, w / 2)} fill={peak === i ? P.blue : P.bar} />;
        })}
      </svg>
      <span style={{ fontSize: 14, color: P.muted, marginTop: 14 }}>{caption}</span>
    </div>
  );
}

/** The busiest goals as rings, the first big and the others beside it, each filled by its share of visitors. */
function RingsHero({ shot, box }: { shot: CardShot; box: Box }) {
  if (shot.hero.kind !== "rings") return null;
  const big = Math.min(box.height * 0.72, box.width * 0.62);
  const spots = [
    { x: 0, y: (box.height - big) / 2 - 20, s: big },
    { x: big * 1.04, y: 0, s: big * 0.5 },
    { x: big * 1.1, y: box.height - big * 0.5 - 40, s: big * 0.44 },
  ];
  return (
    <>
      {shot.hero.goals.map((g, i) => {
        const spot = spots[i]!;
        const s = Math.round(spot.s);
        const stroke = Math.max(8, Math.round(s * 0.075));
        const r = (s - stroke) / 2;
        const c = 2 * Math.PI * r;
        return (
          <div key={g.name} style={{ position: "absolute", left: box.left + spot.x, top: box.top + spot.y, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", position: "relative", width: s, height: s, alignItems: "center", justifyContent: "center" }}>
              <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} style={{ position: "absolute", left: 0, top: 0 }}>
                <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke={P.track} strokeWidth={stroke} />
                {g.rate > 0 && (
                  <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke={P.blue} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${Math.max(stroke, c * Math.min(1, g.rate))} ${c}`} transform={`rotate(-90 ${s / 2} ${s / 2})`} />
                )}
              </svg>
              <span style={{ fontSize: Math.round(s * 0.2), fontWeight: 500, letterSpacing: "-0.02em" }}>{g.share}</span>
            </div>
            <span style={{ fontSize: i === 0 ? 18 : 14, color: i === 0 ? P.text : P.muted, maxWidth: s + 60, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.name}</span>
          </div>
        );
      })}
    </>
  );
}

/** The funnel's steps as columns narrowing to the right and running off the bottom, each with the drop from the one before. */
function FunnelHero({ shot, box }: { shot: CardShot; box: Box }) {
  if (shot.hero.kind !== "funnel") return null;
  const steps = shot.hero.steps;
  const n = Math.max(1, steps.length);
  const gap = Math.round(box.width * 0.05);
  const w = Math.floor((box.width - gap * (n - 1)) / n);
  const tall = box.height - 64;
  // The columns run past the bottom edge, so none of them ends in a hard line.
  const bleed = 160;
  return (
    <div style={{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height + bleed, display: "flex", alignItems: "flex-end", gap }}>
      {steps.map((st, i) => {
        const last = i === steps.length - 1;
        const h = Math.round(Math.max(0.05, st.kept) * tall);
        return (
          <div key={`${i}-${st.name}`} style={{ display: "flex", flexDirection: "column", width: w }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ fontSize: last ? 26 : 20, fontWeight: 500, color: last ? P.text : P.muted }}>{st.share}</span>
              {st.drop && <span style={{ fontSize: 14, color: P.muted }}>{st.drop}</span>}
            </div>
            <span style={{ fontSize: 13, color: P.muted, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{st.name}</span>
            <div style={{ display: "flex", width: w, height: h + bleed, marginTop: 12, borderRadius: 14, background: last ? P.blue : P.bar }} />
          </div>
        );
      })}
    </div>
  );
}

/** The newest weeks of the returning grid, blue by how many came back, the running week dashed, off the right edge. */
function GridHero({ shot, box }: { shot: CardShot; box: Box }) {
  if (shot.hero.kind !== "grid") return null;
  const { rows, max } = shot.hero;
  const cols = Math.max(1, ...rows.map((r) => r.cells.length));
  const cell = Math.floor(Math.min((box.height - 40) / Math.max(1, rows.length), 72));
  const gap = Math.max(4, Math.round(cell * 0.12));
  // Cells widen to fill the box (to a calm proportion), so the grid reaches the edge in either size.
  const width = Math.floor(Math.min((box.width - 72) / cols - gap, cell * 1.8));
  return (
    <div style={{ position: "absolute", left: box.left, top: box.top, display: "flex", flexDirection: "column", gap }}>
      {rows.map((r) => (
        <div key={r.label} style={{ display: "flex", alignItems: "center", gap }}>
          <span style={{ width: 64, fontSize: 13, color: P.muted }}>{r.label}</span>
          {Array.from({ length: cols }, (_, k) => {
            const c = r.cells[k];
            const strength = c && c.rate !== null && max > 0 ? Math.min(1, c.rate / max) : 0;
            return (
              <div
                key={k}
                style={{
                  display: "flex",
                  width,
                  height: cell - gap,
                  borderRadius: 8,
                  background: c ? `rgba(10,132,255,${(0.1 + 0.9 * strength).toFixed(3)})` : P.panel,
                  border: c?.running ? `1px dashed ${P.blue}` : "none",
                }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The overview's four numbers in a tray of two by two. */
function Stats({ shot, width, big = 34 }: { shot: CardShot; width: number; big?: number }) {
  if (shot.hero.kind !== "chart") return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", width, background: P.panel, border: `1px solid ${P.line}`, borderRadius: 16 }}>
      {shot.hero.stats.map((s, i) => (
        <div
          key={s.label}
          style={{ width: "50%", display: "flex", flexDirection: "column", padding: "18px 22px", borderLeft: i % 2 === 1 ? `1px solid ${P.line}` : "none", borderTop: i >= 2 ? `1px solid ${P.line}` : "none" }}
        >
          <span style={{ fontSize: 14, color: P.muted }}>{s.label}</span>
          <span style={{ fontSize: big, fontWeight: 500, letterSpacing: "-0.02em", marginTop: 8, lineHeight: 1 }}>{s.value}</span>
          <span style={{ fontSize: 13, color: P.muted, marginTop: 8 }}>{s.note || " "}</span>
        </div>
      ))}
    </div>
  );
}

function Hero({ shot, images, box, scale }: { shot: CardShot; images: ShotImages; box: Box; scale: number }) {
  switch (shot.hero.kind) {
    case "globe":
      return <GlobeHero shot={shot} box={box} radius={Math.round(300 * scale)} lean={scale > 1 ? 0 : 26} />;
    case "logos":
      return <LogoTiles shot={shot} box={box} unit={Math.round(200 * scale)} images={images} />;
    case "devices":
      return <DeviceHero shot={shot} box={box} images={images} />;
    case "pages":
      return <PageHero shot={shot} box={box} />;
    case "chart":
      return <ChartHero shot={shot} box={box} />;
    case "rings":
      return <RingsHero shot={shot} box={box} />;
    case "funnel":
      return <FunnelHero shot={shot} box={box} />;
    case "grid":
      return <GridHero shot={shot} box={box} />;
  }
}

function Frame({ size, children }: { size: ShareSize; children: ReactNode }) {
  const { width, height } = SHARE_SIZES[size];
  return <div style={{ width, height, display: "flex", position: "relative", background: P.page, fontFamily: "Inter", color: P.text, overflow: "hidden" }}>{children}</div>;
}

/** Where each visual sits in the wide picture, right of the words. */
const WIDE_BOX: Record<ShotHero["kind"], Box> = {
  globe: { left: 580, top: 40, width: 620, height: 590 },
  chart: { left: 650, top: 150, width: 490, height: 390 },
  devices: { left: 650, top: 90, width: 500, height: 460 },
  pages: { left: 640, top: 70, width: 520, height: 480 },
  logos: { left: 650, top: 70, width: 470, height: 480 },
  rings: { left: 650, top: 70, width: 500, height: 500 },
  funnel: { left: 650, top: 120, width: 500, height: 450 },
  grid: { left: 640, top: 90, width: 560, height: 470 },
};

/** Where each visual sits in the tall picture, under the rows. */
const TALL_BOX: Record<ShotHero["kind"], Box> = {
  globe: { left: 70, top: 640, width: 1010, height: 710 },
  chart: { left: 72, top: 800, width: 936, height: 450 },
  pages: { left: 72, top: 760, width: 936, height: 520 },
  devices: { left: 72, top: 720, width: 936, height: 560 },
  logos: { left: 90, top: 730, width: 820, height: 560 },
  rings: { left: 110, top: 760, width: 860, height: 520 },
  funnel: { left: 72, top: 720, width: 936, height: 580 },
  grid: { left: 72, top: 790, width: 1008, height: 520 },
};

/** 1200 x 630: words and rows on the left, the visual off the right edge. */
function Wide({ shot, images }: { shot: CardShot; images: ShotImages }) {
  const chart = shot.hero.kind === "chart";
  const heroBox = WIDE_BOX[shot.hero.kind];
  return (
    <Frame size="wide">
      <Hero shot={shot} images={images} box={heroBox} scale={1} />
      <div style={{ position: "absolute", left: 64, top: 56, display: "flex", flexDirection: "column" }}>
        <Words shot={shot} images={images} width={chart ? 540 : 500} headline={shot.headline.length > 30 ? 36 : 40} />
        <div style={{ display: "flex", marginTop: 26 }}>
          {chart ? <Stats shot={shot} width={520} /> : <Rows rows={shot.rows.slice(0, 5)} width={480} images={images} />}
        </div>
      </div>
    </Frame>
  );
}

/** 1080 x 1350: words, then the rows, then the visual off the bottom edge. */
function Tall({ shot, images }: { shot: CardShot; images: ShotImages }) {
  const chart = shot.hero.kind === "chart";
  const heroBox = TALL_BOX[shot.hero.kind];
  return (
    <Frame size="tall">
      <Hero shot={shot} images={images} box={heroBox} scale={shot.hero.kind === "globe" ? 1.55 : 1.2} />
      <div style={{ position: "absolute", left: 72, top: 72, display: "flex", flexDirection: "column" }}>
        <Words shot={shot} images={images} width={936} headline={shot.headline.length > 30 ? 52 : 58} />
        <div style={{ display: "flex", marginTop: 40 }}>
          {chart ? <Stats shot={shot} width={936} big={44} /> : <Rows rows={shot.rows.slice(0, chartRows(shot))} width={936} images={images} rowH={50} font={20} />}
        </div>
      </div>
    </Frame>
  );
}

/** How many rows the tall image lists above its visual. */
const chartRows = (shot: CardShot) => (shot.hero.kind === "globe" ? 5 : 6);

/** The share image of a card at a size. */
export function CardShotImage({ shot, images, size }: { shot: CardShot; images: ShotImages; size: ShareSize }) {
  return size === "tall" ? <Tall shot={shot} images={images} /> : <Wide shot={shot} images={images} />;
}
