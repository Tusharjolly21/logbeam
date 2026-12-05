"use client";

import { useEffect, useRef, useState } from "react";
import type { RowMark } from "@/lib/dashboard/marks";

/**
 * Small tile before a row label. Shows `src` (a same-origin icon) when there is one and it loads;
 * otherwise a letter in the tone of the mark, so a missing or blocked icon never leaves a gap.
 */
export function MarkTile({
  mark,
  src,
}: {
  mark: RowMark | null;
  src?: string;
}) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The server-rendered <img> can fail before React attaches onError, so look at it once more after hydration.
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setBroken(true);
  }, [src]);
  if (src && !broken)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- tiny same-origin icon, already cached by the route
      <img
        ref={img}
        src={src}
        alt=""
        width={18}
        height={18}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className="size-[18px] shrink-0 rounded-[4px] object-contain"
      />
    );
  if (!mark) return null;
  return (
    <span
      aria-hidden
      className="flex size-5 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold leading-none"
      style={{
        background: `color-mix(in srgb, var(--tone-${mark.tone}) 20%, var(--surface-1))`,
        color: `var(--tone-${mark.tone})`,
      }}
    >
      {mark.letter}
    </span>
  );
}
