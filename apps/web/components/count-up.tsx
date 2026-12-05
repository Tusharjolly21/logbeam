"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect } from "react";

const SPRING = { type: "spring", stiffness: 120, damping: 22, mass: 0.9 } as const;

/**
 * Shows `format(value)` and, when `value` changes (a new date range, a refresh), springs from the
 * old number to the new one. The number lives in a motion value, so the count does not re-render
 * React. The first render shows the final number, so there is no flash and no wrong value without
 * JavaScript. People who ask for reduced motion get the number at once.
 */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (n) => format(Math.round(n)));

  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, SPRING);
    return () => controls.stop();
  }, [value, reduce, mv]);

  return <motion.span>{text}</motion.span>;
}
