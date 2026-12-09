"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { indexAt, positionOf, stepIndex, type ScrubLayout } from "@/lib/ui/scrub";

/**
 * Lets a person read a small chart one point at a time: hover with a mouse, tap or drag with a
 * finger, or focus it and use the arrow keys. Spread `bind` on the element that spans the plot.
 * A mouse clears the point on leave; a finger keeps it until the chart loses focus, so the tip
 * stays readable after the tap.
 */
export function useScrub<T extends HTMLElement = HTMLDivElement>(n: number, layout: ScrubLayout = "slots") {
  const [index, setIndex] = useState<number | null>(null);
  const ref = useRef<T>(null);

  const pick = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      setIndex(indexAt(e.clientX - box.left, box.width, n, layout));
    },
    [n, layout],
  );

  const bind = {
    ref,
    tabIndex: 0,
    onPointerMove: pick,
    onPointerDown: pick,
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse") setIndex(null);
    },
    onBlur: () => setIndex(null),
    // While a point is read, Escape only hides its card instead of stepping the page back.
    "data-own-escape": index !== null ? "" : undefined,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === "Escape") return setIndex(null);
      const next = stepIndex(index, e.key, n);
      if (next === undefined) return;
      e.preventDefault();
      setIndex(next);
    },
  };

  return { index: index !== null && index < n ? index : null, bind, left: (i: number) => positionOf(i, n, layout) };
}

/**
 * The floating card that names the point being read. It is drawn in a layer over the page, so a
 * card or drawer that clips its content never cuts it off. `at` is 0 to 1 across `anchor`; the card
 * sits above the chart (below it when there is no room) and stays within the chart's width.
 */
export function ChartTip({ anchor, at, children }: { anchor: RefObject<HTMLElement | null>; at: number | null; children: ReactNode }) {
  const [box, setBox] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (at === null) return;
    const measure = () => setBox(anchor.current?.getBoundingClientRect() ?? null);
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [anchor, at]);
  if (typeof document === "undefined") return null;
  const f = at === null ? 0 : Math.min(Math.max(at, 0), 1);
  const below = box !== null && box.top < 96;
  return createPortal(
    <AnimatePresence>
      {at !== null && box && (
        <motion.div
          className="pointer-events-none fixed z-[60]"
          initial={false}
          animate={{ left: box.left + f * box.width, top: below ? box.bottom + 8 : box.top - 8 }}
          transition={{ type: "spring", stiffness: 520, damping: 42, mass: 0.7 }}
          style={{ x: `${-f * 100}%`, y: below ? "0%" : "-100%" }}
        >
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: below ? -4 : 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className="chart-tip"
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** One "name … value" line inside a ChartTip, with an optional colour dot. */
export function TipRow({ label, value, dot, strong = false }: { label: ReactNode; value: ReactNode; dot?: string; strong?: boolean }) {
  return (
    <div className="tabular mt-1 flex items-center justify-between gap-6">
      <span className="flex items-center gap-1.5 text-muted">
        {dot && <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />}
        {label}
      </span>
      <span className={strong ? "font-semibold text-ink" : "text-ink"}>{value}</span>
    </div>
  );
}
