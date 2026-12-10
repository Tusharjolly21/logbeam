"use client";

import { useCallback, useEffect, useState, type DependencyList, type RefObject } from "react";
import { overflowEdges, type OverflowEdges } from "@/lib/ui/overflow-edges";

/**
 * For a row that scrolls sideways on narrow screens: centres the current item (`[aria-current]` or
 * `[aria-pressed="true"]`) whenever `deps` change, and reports which edges have more behind them.
 * Put the result in `data-edges` and pass `onScroll`; globals.css fades those edges.
 */
export function useScrollEdges(ref: RefObject<HTMLElement | null>, deps: DependencyList): { edges: OverflowEdges; onScroll: () => void } {
  const [edges, setEdges] = useState<OverflowEdges>("none");
  const onScroll = useCallback(() => {
    const el = ref.current;
    if (el) setEdges(overflowEdges(el.scrollLeft, el.clientWidth, el.scrollWidth));
  }, [ref]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const current = el.querySelector<HTMLElement>("[aria-current], [aria-pressed='true']");
    if (current && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2);
    onScroll();
    const ro = new ResizeObserver(onScroll);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onScroll, ...deps]);

  return { edges, onScroll };
}
