import { PLATFORM_INFO } from "@/lib/launches/platforms";
import type { Platform } from "@/lib/launches/types";
import { RocketIcon } from "../icons";
import { BrandGlyph } from "../row-glyph";

/**
 * The launch platform's logo on a soft tile tinted with its brand colour, or a rocket for "somewhere else".
 * Never a letter. Decorative: the platform's name is always written next to it.
 */
export function PlatformMark({ platform, size = 40, className = "" }: { platform: Platform; size?: number; className?: string }) {
  const brand = PLATFORM_INFO[platform].brand;
  const inner = Math.round(size * 0.55);
  return (
    <span
      aria-hidden
      data-platform={platform}
      className={`inline-flex shrink-0 items-center justify-center border border-line bg-surface shadow-[0_1px_2px_rgba(0,0,0,.05)] ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}
    >
      {brand ? <BrandGlyph id={brand} size={inner} /> : <RocketIcon width={inner} height={inner} className="text-accent" />}
    </span>
  );
}
