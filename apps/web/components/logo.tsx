import Link from "next/link";
import { useId } from "react";

/** The LogBeam mark: a rising line ending in a bright point, on the beam gradient. */
export function LogoMark({ size = 28 }: { size?: number }) {
  // Unique per instance: a gradient defined in a hidden copy of the mark would not paint the visible one.
  const gradient = `lb-mark-${useId().replace(/:/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={gradient} x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6a56ff" />
          <stop offset="1" stopColor="#2db8e8" />
        </linearGradient>
      </defs>
      <rect width="28" height="28" rx="8" fill={`url(#${gradient})`} />
      <path d="M6.5 18.5 11 13.2l3.4 2.8 6.6-7.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="21" cy="8.4" r="2.1" fill="#fff" />
    </svg>
  );
}

/** Mark plus wordmark, linking home. */
export function Logo({ href = "/dashboard", size = 28, collapse = false }: { href?: string; size?: number; /** Show only the mark on small screens. */ collapse?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-lg" aria-label="LogBeam home">
      <LogoMark size={size} />
      <span className={`font-display text-[1.15rem] font-semibold tracking-tight ${collapse ? "hidden sm:inline" : ""}`}>LogBeam</span>
    </Link>
  );
}
