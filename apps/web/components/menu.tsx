"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A dropdown built on <details>, so it opens without JavaScript. The script only adds what
 * <details> lacks: it closes on an outside click, on Escape, and after a link inside is chosen.
 */
export function Menu({ summary, summaryClassName, panelClassName, label, children }: { summary: ReactNode; summaryClassName?: string; panelClassName?: string; label?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const close = () => el.removeAttribute("open");
    const onPointer = (e: PointerEvent) => {
      if (el.open && !el.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) {
        close();
        el.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details ref={ref} data-menu className="group relative">
      <summary aria-label={label} className={`list-none [&::-webkit-details-marker]:hidden cursor-pointer ${summaryClassName ?? ""}`}>
        {summary}
      </summary>
      <div className={`anim-pop absolute z-40 ${panelClassName ?? ""}`} onClick={(e) => (e.target as HTMLElement).closest("a, button[data-close]") && ref.current?.removeAttribute("open")}>
        {children}
      </div>
    </details>
  );
}
