import type { RowMark } from "@/lib/dashboard/marks";

/** A rounded letter tile in the tone of the mark: stands in for a site or browser icon without loading any image. */
export function MarkTile({ mark }: { mark: RowMark }) {
  return (
    <span
      aria-hidden
      className="flex size-5 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold leading-none"
      style={{ background: `color-mix(in srgb, var(--tone-${mark.tone}) 20%, var(--surface-1))`, color: `var(--tone-${mark.tone})` }}
    >
      {mark.letter}
    </span>
  );
}
