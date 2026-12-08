"use client";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { useRef } from "react";
import { HeroDashboard } from "./hero-dashboard";

/**
 * The product, framed as an app window, leaning back in perspective. As the page scrolls it
 * stands up and settles flat, on a spring, so the motion trails the scroll a touch and lands
 * softly. A single bright edge (the "beam") sweeps across the top once after load.
 */
export function HeroShowcase() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 25%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 26, mass: 0.6 });
  const rotateX = useTransform(progress, [0, 1], [16, 0]);
  const scale = useTransform(progress, [0, 1], [0.94, 1]);
  const y = useTransform(progress, [0, 1], [24, 0]);

  return (
    <div ref={ref} className="relative mx-auto mt-12 max-w-6xl px-3 sm:mt-16 sm:px-6">
      {/* Soft accent light behind the window. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[8%] -top-10 bottom-1/3 rounded-[50%] opacity-80 blur-3xl"
        style={{ background: "radial-gradient(closest-side, var(--accent-wash), transparent)" }}
      />
      {/* The entrance (CSS) and the scroll tilt (framer) both set transform, so they sit on separate elements. */}
      <div className="anim-rise [--delay:360ms]" style={{ perspective: 1400 }}>
      <motion.div
        style={reduce ? undefined : { rotateX, scale, y, transformOrigin: "50% 0%" }}
        className="relative overflow-hidden rounded-[22px] border border-line bg-surface-1 shadow-[var(--shadow-pop)] sm:rounded-[28px]"
      >
        <div className="relative flex h-10 items-center gap-2 border-b border-line bg-surface-1 px-4" aria-hidden>
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="mx-auto hidden rounded-full bg-tray px-4 py-1 text-[11px] text-muted sm:block">logbeam.io/dashboard</span>
          <span className="w-14" />
          <span className="absolute inset-x-0 -bottom-px h-px overflow-hidden">
            <span className="anim-beam absolute inset-y-0 left-0 w-1/3 bg-[linear-gradient(90deg,transparent,var(--accent),transparent)]" />
          </span>
        </div>
        <HeroDashboard />
      </motion.div>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-surface-0 to-transparent" />
    </div>
  );
}
