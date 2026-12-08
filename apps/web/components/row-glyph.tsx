import { brandIcon } from "@/lib/icons/brands";
import type { BrandId } from "@/lib/icons/brands";
import type { DeviceKind } from "@/lib/icons/resolve";
import { MonitorIcon, PhoneIcon, TabletIcon } from "./icons";

const SIZE = 18;

/** A bundled brand logo, drawn inline: no request, works offline, follows dark mode for black marks. */
export function BrandGlyph({ id, size = SIZE }: { id: BrandId; size?: number }) {
  const { color, path } = brandIcon(id);
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      data-brand={id}
      className="shrink-0"
      fill={color ?? "var(--text-primary)"}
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
