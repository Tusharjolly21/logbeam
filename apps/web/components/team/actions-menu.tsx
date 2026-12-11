"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Floating } from "./floating";

export interface MenuAction {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

const POP = { type: "spring", stiffness: 520, damping: 34, mass: 0.7 } as const;

/** A round "more" button with a short list of actions, springing open from its corner. */
export function ActionsMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (actions.length === 0) return <span className="size-8" aria-hidden />;
  return (
    <div data-small ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-0 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="currentColor">
          <circle cx="3.5" cy="8" r="1.3" />
          <circle cx="8" cy="8" r="1.3" />
          <circle cx="12.5" cy="8" r="1.3" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <Floating anchor={button}>
          <motion.div
            ref={pop}
            role="menu"
            initial={reduce ? false : { opacity: 0, scale: 0.92, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -4 }}
            transition={POP}
            style={{ transformOrigin: "top right" }}
            className="card min-w-44 p-1.5 !shadow-[var(--shadow-pop)]"
          >
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  a.onSelect();
                }}
                className={`flex w-full rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-surface-0 focus-visible:bg-surface-0 focus-visible:outline-none ${a.danger ? "text-critical" : "text-ink"}`}
              >
                {a.label}
              </button>
            ))}
          </motion.div>
          </Floating>
        )}
      </AnimatePresence>
    </div>
  );
}
