"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "framer-motion";
import { useMemo, useRef, useState } from "react";
import type { Tone } from "@/lib/dashboard/marks";
import { WORLD_SAMPLE } from "@/lib/marketing/content";
import { useAfterIdle, useOnScreen, useTicker } from "./reveal";

/** The faint disc shown until the globe draws: same size, so nothing moves when it arrives. */
const placeholder = <div className="aspect-square w-full rounded-full bg-[var(--text-primary)]/[0.035]" aria-hidden />;

/**
 * The globe's code and map data load in their own chunk, and only once the page has painted and gone
 * quiet: in the hero it is on screen at once, and loading it straight away held back the headline.
 */
const Globe = dynamic(() => import("../globe").then((m) => m.Globe), { ssr: false, loading: () => placeholder });

/** Sample globe for the landing page: a visit "arrives" from a sample country every couple of seconds while on screen. */
export function WorldGlobe({ tone }: { tone?: Tone } = {}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const idle = useAfterIdle();
  const on = useOnScreen(ref) && !reduce;
  const pins = useMemo(() => WORLD_SAMPLE.map((c) => ({ country: c.country, weight: c.visitors })), []);
  const [tick, setTick] = useState(0);
  useTicker(on, 1800, () => setTick((t) => t + 1));
  const flash = useMemo(() => new Set(tick ? [WORLD_SAMPLE[(tick * 5) % WORLD_SAMPLE.length]!.country] : []), [tick]);
  return (
    <div ref={ref}>
      {idle ? <Globe pins={pins} flash={flash} tone={tone} label="Globe of sample visitors, most from the United States, India and Germany." /> : placeholder}
    </div>
  );
}
