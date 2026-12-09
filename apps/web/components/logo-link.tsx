"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

/**
 * Drops focus after a mouse or touch click (`detail` counts clicks; it is 0 for Enter). Otherwise the
 * link keeps focus, and the next key press (an arrow or space to scroll) makes the browser draw the
 * keyboard focus ring around it. Keyboard users still get the ring when they tab to it.
 */
export function blurAfterPointerClick(e: Pick<MouseEvent<HTMLElement>, "detail" | "currentTarget">): void {
  if (e.detail > 0) e.currentTarget.blur();
}

/** A link home that doesn't keep a focus ring after being clicked. */
export function LogoLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={className} aria-label="LogBeam home" onClick={blurAfterPointerClick}>
      {children}
    </Link>
  );
}
