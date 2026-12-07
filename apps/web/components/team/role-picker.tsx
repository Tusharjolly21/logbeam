"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Floating } from "./floating";
import { CheckIcon, ChevronDownIcon } from "../icons";

export interface RoleOption {
  value: string;
  label: string;
  help: string;
}

const POP = { type: "spring", stiffness: 520, damping: 34, mass: 0.7 } as const;

/**
 * A role pill that opens a small list of roles with what each may do. Choosing one calls
 * `onChange`. Keyboard: arrows move, Enter or Space picks, Escape closes.
 */
export function RolePicker({ value, options, onChange, disabled = false, label = "Role" }: { value: string; options: RoleOption[]; onChange: (v: string) => void; disabled?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLUListElement>(null);
  const listId = useId();
  const reduce = useReducedMotion();
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  function choose(i: number) {
    const o = options[i];
    setOpen(false);
    button.current?.focus();
    if (o && o.value !== value) onChange(o.value);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") {
      setOpen(false);
      button.current?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((a) => (a + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    } else if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      choose(active);
    }
  }

  return (
    <div ref={root} className="relative" onKeyDown={onKey}>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${current?.label ?? value}`}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-1 py-1 pl-3 pr-2 text-[0.8125rem] font-medium transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
      >
        {current?.label ?? value}
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={POP} className="text-muted">
          <ChevronDownIcon width={13} height={13} />
        </motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <Floating anchor={button}>
          <motion.ul
            ref={pop}
            id={listId}
            role="listbox"
            aria-label={label}
            initial={reduce ? false : { opacity: 0, scale: 0.94, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -4 }}
            transition={POP}
            style={{ transformOrigin: "top right" }}
            className="card w-64 p-1.5 !shadow-[var(--shadow-pop)]"
          >
            {options.map((o, i) => {
              const selected = o.value === value;
              return (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={selected}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2.5 ${i === active ? "bg-surface-0" : ""}`}
                >
                  <span className="mt-0.5 flex w-4 shrink-0 text-accent">{selected && <CheckIcon />}</span>
                  <span>
                    <span className="block text-sm font-medium">{o.label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted">{o.help}</span>
                  </span>
                </li>
              );
            })}
          </motion.ul>
          </Floating>
        )}
      </AnimatePresence>
    </div>
  );
}
