"use client";

import { useLayoutEffect, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Renders a popover at the document root, pinned under the right edge of `anchor`, so lists
 * and trays that clip their content (for row animations) never cut it off. It follows the
 * anchor on scroll and resize.
 */
export function Floating({ anchor, children }: { anchor: RefObject<HTMLElement | null>; children: ReactNode }) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 6, right: window.innerWidth - r.right });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchor]);
  if (!pos) return null;
  return createPortal(<div style={{ position: "fixed", top: pos.top, right: pos.right, zIndex: 60 }}>{children}</div>, document.body);
}
