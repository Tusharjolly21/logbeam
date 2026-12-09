"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { brandForHost, brandIcon } from "@/lib/icons/brands";
import { faviconUrl, siteDomain } from "@/lib/icons/resolve";
import { AppTile, MiniGlobe } from "./add-site-mark";

const SWAP = { type: "spring", stiffness: 420, damping: 26 } as const;

/**
 * Option C: the globe tile until the domain field holds a real domain, then that site's own logo
 * (a bundled brand mark, else its favicon) springs in on the same tile. A broken favicon falls back
 * to the globe.
 */
export function LiveSiteMark({ domain, size = 60 }: { domain: string; size?: number }) {
  const reduce = useReducedMotion();
  const host = siteDomain(domain);
  const [broken, setBroken] = useState<string | null>(null);
  const brand = host ? brandForHost(host) : null;
  const key = host && (brand || broken !== host) ? host : "globe";
  const inner = Math.round(size * 0.5);
  return (
    <AppTile size={size}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={key}
          className="flex items-center justify-center"
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, filter: "blur(4px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, filter: "blur(4px)" }}
          transition={SWAP}
        >
          {key === "globe" ? (
            <MiniGlobe size={Math.round(size * 0.8)} />
          ) : brand ? (
            <svg viewBox="0 0 24 24" width={inner} height={inner} fill={brandIcon(brand).color ?? "#fff"}>
              <path d={brandIcon(brand).path} />
            </svg>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- tiny same-origin icon, cached by the route
            <img src={faviconUrl(host!)} alt="" width={inner} height={inner} onError={() => setBroken(host)} className="rounded-[6px] object-contain" style={{ width: inner, height: inner }} />
          )}
        </motion.span>
      </AnimatePresence>
    </AppTile>
  );
}
