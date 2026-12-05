import Link from "next/link";

/** The LogBeam mark: a rising line ending in a bright point, on a flat accent tile. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className="shrink-0">
      <rect width="28" height="28" rx="8" fill="var(--accent)" />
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
      <span className={`font-display text-[1.1rem] font-semibold tracking-tight ${collapse ? "hidden sm:inline" : ""}`}>LogBeam</span>
    </Link>
  );
}
