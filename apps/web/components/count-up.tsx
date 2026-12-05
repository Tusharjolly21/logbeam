"use client";

import { useEffect, useRef, useState } from "react";
import { countAt } from "@/lib/motion";

const DURATION_MS = 800;

/**
 * Shows `format(value)` and, when `value` changes (a new date range, a refresh), counts from the
 * old number to the new one. The first render shows the final number, so there is no flash and no
 * wrong value without JavaScript. People who ask for reduced motion get the number at once.
 */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const n = countAt(from, value, now - start, DURATION_MS);
      current.current = n;
      setShown(n);
      if (n !== value) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{format(shown)}</>;
}
