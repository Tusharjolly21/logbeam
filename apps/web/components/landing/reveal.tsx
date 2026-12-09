"use client";

import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";

const VARIANTS = {
  hidden: { opacity: 0, y: 28, filter: "blur(6px)" },
  shown: { opacity: 1, y: 0, filter: "blur(0px)" },
};

/**
 * Springs its children up into place the first time they scroll into view.
 *
 * The server renders them already in place, so the page is complete without JavaScript and nothing
 * above the fold blinks. After hydration, only content still below the fold is hidden (unseen, so
 * no flash) and then revealed as it arrives. Reduced motion: never hidden, never moved.
 */
export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; /** Seconds, for staggering siblings. */ delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const controls = useAnimationControls();
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (reduce || !el || typeof IntersectionObserver === "undefined") return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already on screen
    controls.set("hidden");
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        void controls.start("shown");
        io.disconnect();
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [controls, reduce]);

  return (
    <motion.div
      ref={ref}
      initial={false}
      animate={controls}
      variants={VARIANTS}
      transition={{ type: "spring", stiffness: 120, damping: 20, mass: 0.9, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * True while `ref` is on screen. Drives the looping demos, so they only run when someone can see
 * them and stop costing anything once scrolled past.
 */
export function useOnScreen(ref: React.RefObject<Element | null>, margin = "0px"): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setOn(!!entry?.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin]);
  return on;
}

/**
 * Calls `tick` every `ms` while `active`. The latest `tick` is read from a ref, so callers can pass
 * an inline function without restarting the timer.
 */
export function useTicker(active: boolean, ms: number, tick: () => void) {
  const fn = useRef(tick);
  fn.current = tick;
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => fn.current(), ms);
    return () => window.clearInterval(id);
  }, [active, ms]);
}

/**
 * False until the browser has painted the page and has a quiet moment (or `timeout` ms pass). Heavy
 * decoration, like the globe, waits for it so it never holds up the first paint of the text.
 */
export function useAfterIdle(timeout = 1500): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setIdle(true), { timeout });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(() => setIdle(true), 200);
    return () => window.clearTimeout(id);
  }, [timeout]);
  return idle;
}
