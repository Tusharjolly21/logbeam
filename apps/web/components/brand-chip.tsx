import type { BrandId, MarkId, MonogramId } from "@/lib/icons/brands";
import { BrandGlyph } from "./row-glyph";

/**
 * Names whose logo is not in the bundled set get a monogram tile in their own colour instead, so
 * every name in a row still leads with a mark.
 */
const MONOGRAMS: Record<MonogramId, { letter: string; color: string }> = {
  dodo: { letter: "D", color: "var(--tone-teal)" },
  polar: { letter: "P", color: "var(--text-primary)" },
};

const isMonogram = (id: MarkId): id is MonogramId => id in MONOGRAMS;

/** The logo of a tool, company or service: the bundled brand logo, or a monogram tile. Decorative. */
export function BrandMark({ id, size = 16 }: { id: MarkId; size?: number }) {
  if (isMonogram(id)) {
    const { letter, color } = MONOGRAMS[id];
    return (
      <span
        aria-hidden
        data-brand={id}
        className="inline-flex shrink-0 items-center justify-center rounded-[5px] font-semibold leading-none"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.62), color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}
      >
        {letter}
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
