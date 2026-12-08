import type { ReactNode } from "react";
import type { Tone } from "@/lib/dashboard/marks";
import { IconTile } from "./icon-tile";

/**
 * A section heading led by a line icon on a tile, so every block of a page can be found by its
 * icon before it is read. `tone` tints the tile; leave it out for the quiet grey one.
 */
export function SectionTitle({
  icon,
  tone,
  as: Tag = "h2",
  id,
  size = "base",
  className = "",
  children,
}: {
  icon: ReactNode;
  tone?: Tone | "accent";
  as?: "h1" | "h2" | "h3";
  id?: string;
  /** base: card and section titles. sm: a sub-section inside one. */
  size?: "base" | "sm";
  className?: string;
  children: ReactNode;
}) {
  const text = size === "sm" ? "text-sm font-semibold" : "font-display text-base font-semibold tracking-tight";
  return (
    <Tag id={id} className={`flex items-center gap-2.5 ${text} ${className}`}>
      <IconTile size="sm" tone={tone}>
        {icon}
      </IconTile>
      <span className="min-w-0">{children}</span>
    </Tag>
  );
}
