import type { ReactNode } from "react";
import type { Tone } from "@/lib/dashboard/marks";

const SIZE = {
  sm: "size-7 rounded-[9px] [&>svg]:size-[15px]",
  md: "size-9 rounded-[11px] [&>svg]:size-[17px]",
  lg: "size-11 rounded-[13px] [&>svg]:size-5",
} as const;

/**
 * A line icon on a small rounded tile. Leads list rows, feature cards and settings, so a row is
 * recognisable before it is read. Decorative: always next to its text.
 *
 * Monochrome on purpose (Dec 9 redesign): every tile is the same quiet grey with an ink icon, so
 * pages read calm instead of a rainbow of tints. `tone` is accepted for older call sites and
 * ignored; colour is kept for data (charts, deltas) and brand logos.
 */
export function IconTile({ children, size = "md", className = "" }: { children: ReactNode; /** Ignored: tiles are monochrome. */ tone?: Tone | "accent"; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span aria-hidden className={`icon-tile flex shrink-0 items-center justify-center ${SIZE[size]} ${className}`}>
      {children}
    </span>
  );
}
