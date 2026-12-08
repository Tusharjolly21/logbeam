"use client";

import { useEffect, useRef, useState } from "react";
import type { RowMark } from "@/lib/dashboard/marks";
import { faviconUrl, type RowIcon } from "@/lib/icons/resolve";
import { GlobeIcon } from "./icons";
import { BrandGlyph, DeviceGlyph } from "./row-glyph";

/**
 * Small tile before a row label. A bundled brand or device icon is drawn straight away. A site's
 * favicon comes from this server and, if it is missing or blocked, gives way to a globe tinted in the
 * tone of the mark, so a row never has a gap and never shows a bare letter.
 */
export function MarkTile({
  mark,
  icon,
}: {
  mark: RowMark | null;
  icon?: RowIcon | null;
}) {
  if (icon?.kind === "brand") return <BrandGlyph id={icon.id} />;
  if (icon?.kind === "device") return <DeviceGlyph id={icon.id} />;
  return <FaviconOrLetter mark={mark} domain={icon?.name} />;
}

function FaviconOrLetter({
  mark,
  domain,
}: {
  mark: RowMark | null;
  domain?: string;
}) {
  const src = domain ? faviconUrl(domain) : undefined;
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
      <GlobeIcon width={12} height={12} strokeWidth={1.6} />
    </span>
  );
}
