import { useId } from "react";
import { sparklinePaths } from "@/lib/all-sites/sparkline";

/** A small visitor trend with a fading fill. Decorative: the numbers next to it carry the meaning. */
export function Sparkline({ values, width = 120, height = 36, className = "" }: { values: readonly number[]; width?: number; height?: number; className?: string }) {
  const gradient = useId();
  const { line, area } = sparklinePaths(values, width, height);
  if (!line) return <span className={className} style={{ width, height }} aria-hidden />;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={`shrink-0 overflow-visible text-accent ${className}`} aria-hidden>
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradient})`} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
