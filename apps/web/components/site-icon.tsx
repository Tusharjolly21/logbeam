"use client";

import { useEffect, useRef, useState } from "react";
import { faviconUrl } from "@/lib/icons/resolve";
import { GlobeIcon } from "./icons";

/**
 * A website's own icon (its favicon, fetched and cached by this server) on a rounded tile. When the
 * site has none, or icons are turned off, a globe on a quiet grey tile takes its place. Decorative.
 */
export function SiteIcon({
  domain,
  size = 32,
  remote = true,
  glyph,
}: {
  domain: string;
  size?: number;
  /** False skips the favicon request. */ remote?: boolean;
  /** The favicon or globe's own size; by default a little over half the tile. */ glyph?: number;
}) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The server-rendered <img> can fail before React attaches onError, so look at it once more after hydration.
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setBroken(true);
  }, [domain]);
  const inner = glyph ?? Math.round(size * 0.56);
  const tile = "flex shrink-0 items-center justify-center rounded-[28%] border border-line";
  if (remote && !broken)
    return (
      <span aria-hidden className={`${tile} bg-surface-1`} style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny same-origin icon, already cached by the route */}
        <img ref={img} src={faviconUrl(domain)} alt="" width={inner} height={inner} loading="lazy" decoding="async" onError={() => setBroken(true)} className="rounded-[3px] object-contain" style={{ width: inner, height: inner }} />
      </span>
    );
  return (
    <span
      aria-hidden
      data-fallback="globe"
      className={`${tile} icon-tile`}
      style={{ width: size, height: size }}
    >
      <GlobeIcon width={inner} height={inner} strokeWidth={1.5} />
    </span>
  );
}
