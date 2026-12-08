import type { ReactNode } from "react";
import type { Tone } from "@/lib/dashboard/marks";

const SIZE = {
  sm: "size-7 rounded-[9px] [&>svg]:size-[15px]",
  md: "size-9 rounded-[11px] [&>svg]:size-[17px]",
  lg: "size-11 rounded-[13px] [&>svg]:size-5",
} as const;

/**
 * A line icon on a small rounded tile: the quiet grey tile and muted icon by default, or tinted
 * with one of the panel tones. Leads list rows, feature cards and settings, so a row is
 * recognisable before it is read. Decorative: always next to its text.
 */
export function IconTile({ children, tone, size = "md", className = "" }: { children: ReactNode; tone?: Tone | "accent"; size?: keyof typeof SIZE; className?: string }) {
  const color = tone === "accent" ? "var(--accent)" : tone ? `var(--tone-${tone})` : undefined;
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center border border-line ${color ? "" : "bg-surface-2 text-muted"} ${SIZE[size]} ${className}`}
      style={color ? { color, background: `color-mix(in srgb, ${color} 11%, var(--surface-1))`, borderColor: `color-mix(in srgb, ${color} 18%, var(--border))` } : undefined}
    >
      {children}
    </span>
  );
}
