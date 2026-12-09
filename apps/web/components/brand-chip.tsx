import type { ComponentType, SVGProps } from "react";
import type { BrandId, MarkId, MonogramId } from "@/lib/icons/brands";
import { CardIcon, ChartIcon, CoinIcon } from "./icons";
import { BrandGlyph } from "./row-glyph";

/**
 * Names whose logo is not in the bundled set get a line icon on a tile in their own colour instead
 * (never a bare letter), so every name in a row still leads with a mark.
 */
const MONOGRAMS: Record<MonogramId, { icon: ComponentType<SVGProps<SVGSVGElement>>; color: string }> = {
  dodo: { icon: CoinIcon, color: "var(--tone-teal)" },
  polar: { icon: CardIcon, color: "var(--tone-blue)" },
  fathom: { icon: ChartIcon, color: "var(--tone-purple)" },
};

const isMonogram = (id: MarkId): id is MonogramId => id in MONOGRAMS;

/** The logo of a tool, company or service: the bundled brand logo, or an icon tile. Decorative. */
export function BrandMark({ id, size = 16 }: { id: MarkId; size?: number }) {
  if (isMonogram(id)) {
    const { icon: Glyph, color } = MONOGRAMS[id];
    const inner = Math.round(size * 0.75);
    return (
      <span
        aria-hidden
        data-brand={id}
        className="inline-flex shrink-0 items-center justify-center rounded-[5px]"
        style={{ width: size, height: size, color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}
      >
        <Glyph width={inner} height={inner} strokeWidth={1.6} />
      </span>
    );
  }
  return <BrandGlyph id={id as BrandId} size={size} />;
}

/** A name with its logo, as a small pill. */
export function BrandChip({ id, label, className = "" }: { id: MarkId; label: string; className?: string }) {
  return (
    <span className={`chip ${className}`}>
      <BrandMark id={id} size={13} />
      {label}
    </span>
  );
}
