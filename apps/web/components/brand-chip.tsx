import type { MarkId } from "@/lib/icons/brands";
import { BrandGlyph } from "./row-glyph";

/** The real logo of a tool, company or service (never a letter or a stand-in icon). Decorative. */
export function BrandMark({ id, size = 16 }: { id: MarkId; size?: number }) {
  return <BrandGlyph id={id} size={size} />;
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
