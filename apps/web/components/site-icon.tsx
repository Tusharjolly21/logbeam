"use client";

import { useEffect, useRef, useState } from "react";
import { rowMark } from "@/lib/dashboard/marks";
import { faviconUrl } from "@/lib/icons/resolve";
import { GlobeIcon } from "./icons";

/**
 * A website's own icon (its favicon, fetched and cached by this server) on a rounded tile. When the
 * site has none, or icons are turned off, a globe tinted in the site's colour takes its place. Decorative.
 */
export function SiteIcon({ domain, size = 32, remote = true }: { domain: string; size?: number; /** False skips the favicon request. */ remote?: boolean }) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The server-rendered <img> can fail before React attaches onError, so look at it once more after hydration.
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setBroken(true);
  }, [domain]);
  const tone = rowMark("source", domain)?.tone ?? "blue";
  const inner = Math.round(size * 0.56);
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
      className={tile}
      style={{ width: size, height: size, color: `var(--tone-${tone})`, background: `color-mix(in srgb, var(--tone-${tone}) 14%, var(--surface-1))` }}
    >
      <GlobeIcon width={inner} height={inner} strokeWidth={1.5} />
    </span>
  );
}
