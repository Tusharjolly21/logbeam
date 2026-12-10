/**
 * The bar behind a ranked row: a faint track across the whole row with the share filled in on top.
 * The track keeps every row the same shape, so a short bar reads as "a small share" instead of a
 * grey chip that is too small for its label. The fill has a straight end (the track's rounded
 * corners clip its start), so a short fill never looks like a pill cut through its text.
 * Place it first inside a `relative` box; the row's label and marks sit above it.
 */
export function BarTrack({ percent, className = "rounded-lg", animate = true }: { percent: number; className?: string; /** Grow in on first paint. */ animate?: boolean }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} style={{ background: "var(--bar-track)" }}>
      <span
        className={`absolute inset-y-0 left-0 transition-[width,filter] duration-500 ease-out group-hover:brightness-95 ${animate ? "anim-bar" : ""}`}
        style={{ width: `${percent}%`, background: "var(--bar-fill)" }}
      />
    </span>
  );
}
