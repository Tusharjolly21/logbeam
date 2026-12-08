import type { CSSProperties } from "react";
import Link from "next/link";
import { LOCKUP, MARK, WORDMARK } from "@/lib/brand/brand";

/**
 * Sizes of the mark next to live text, in em of that text, from the lockup's proportions
 * (lib/brand/brand.ts): the text's caps are 42 of the mark's 48 units tall.
 */
const CAP = WORDMARK.capHeight / 100; // Inter's cap height, in em
const UNIT = CAP / LOCKUP.capHeight; // one mark unit, in em
export const MARK_EM = {
  height: MARK.height * UNIT,
  gap: LOCKUP.gap * UNIT,
  /** Drops the mark so that the sun's foot sits on the text baseline (zero today: the foot is the mark's bottom). */
  baselineShift: -(MARK.height - MARK.baseline) * UNIT,
} as const;

const em = (n: number) => `${Math.round(n * 10_000) / 10_000}em`;

/** The LogBeam mark, a half-sun sliced into beams, in the current text colour (ink in light mode, white in dark). */
export function LogoMark({ height = em(MARK_EM.height), title, style }: { /** Any CSS length; the width follows. */ height?: string; title?: string; style?: CSSProperties }) {
  return (
    <svg
      viewBox={`0 0 ${MARK.width} ${MARK.height}`}
      style={{ height, width: "auto", aspectRatio: `${MARK.width} / ${MARK.height}`, ...style }}
      className="inline-block shrink-0"
      fill="currentColor"
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
    >
      <path d={MARK.path} />
    </svg>
  );
}

const TEXT_SIZE = { md: "text-[1.1rem]", lg: "text-[1.3rem]" } as const;

/** Mark plus wordmark, linking home. The mark sits on the wordmark's baseline, as in the lockup. */
export function Logo({ href = "/dashboard", size = "md", collapse = false }: { href?: string; size?: keyof typeof TEXT_SIZE; /** Show only the mark on small screens. */ collapse?: boolean }) {
  return (
    <Link href={href} className={`inline-flex items-center rounded-lg ${TEXT_SIZE[size]}`} aria-label="LogBeam home">
      <span className="whitespace-nowrap font-display font-semibold leading-none tracking-tight">
        <LogoMark style={{ verticalAlign: em(MARK_EM.baselineShift) }} />
        <span className={collapse ? "hidden sm:inline" : ""} style={{ marginLeft: em(MARK_EM.gap) }}>
          LogBeam
        </span>
      </span>
    </Link>
  );
}
