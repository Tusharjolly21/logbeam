import { brandArtUrl, brandIcon } from "@/lib/icons/brands";
import type { BrandId } from "@/lib/icons/brands";
import type { DeviceKind } from "@/lib/icons/resolve";
import { MonitorIcon, PhoneIcon, TabletIcon } from "./icons";

const SIZE = 18;

/**
 * A brand's real logo. Full-colour marks (Google's G, Gemini's spark, Slack...) are the official artwork, served from
 * this origin and cached; one-colour marks are drawn inline, and near-black ones follow the text colour. `surface`
 * "dark" is for a tile that is dark in both themes. Decorative: the name always sits beside it.
 */
export function BrandGlyph({ id, size = SIZE, surface }: { id: BrandId; size?: number; surface?: "dark" }) {
  const art = brandArtUrl(id);
  if (art) {
    const dark = brandArtUrl(id, { dark: true });
    const img = (src: string, className = "") => (
      // Low priority: a decorative icon, so React does not preload it ahead of the page's own resources.
      // eslint-disable-next-line @next/next/no-img-element -- tiny same-origin SVG, cached; next/image adds nothing here
      <img src={src} alt="" width={size} height={size} draggable={false} decoding="async" fetchPriority="low" className={`block h-full w-full object-contain ${className}`} />
    );
    return (
      <span aria-hidden data-brand={id} className="inline-flex shrink-0" style={{ width: size, height: size }}>
        {surface === "dark" ? img(dark!) : dark === art ? img(art) : (
          <>
            {img(art, "brand-art-light")}
            {img(dark!, "brand-art-dark")}
          </>
        )}
      </span>
    );
  }
  const { color, path } = brandIcon(id);
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      data-brand={id}
      className="shrink-0"
      fill={color ?? (surface === "dark" ? "#fff" : "var(--text-primary)")}
    >
      <path d={path} />
    </svg>
  );
}

const DEVICE_ICONS = {
  desktop: MonitorIcon,
  mobile: PhoneIcon,
  tablet: TabletIcon,
} as const satisfies Record<DeviceKind, typeof MonitorIcon>;

/** Desktop, phone or tablet outline in the muted text colour. */
export function DeviceGlyph({ id }: { id: DeviceKind }) {
  const Icon = DEVICE_ICONS[id];
  return (
    <Icon
      width={SIZE}
      height={SIZE}
      data-device={id}
      className="shrink-0 text-muted"
    />
  );
}
