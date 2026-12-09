"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { edgeIndex, matchIndex, stepIndex } from "@/lib/ui/listbox";
import { CheckIcon, ChevronsIcon } from "./icons";

export interface SelectOption {
  value: string;
  label: string;
  /** A second, quieter line under the label. */
  hint?: string;
  /** A line icon or logo before the label. */
  icon?: ReactNode;
  disabled?: boolean;
}

interface SelectProps {
  options: readonly SelectOption[];
  /** Controlled value. Leave out and use `defaultValue` for a plain form field. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Form field name: the value is posted with the form, like a native select. */
  name?: string;
  required?: boolean;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  "aria-label"?: string;
  id?: string;
  /** sm: 32px tall, for toolbars. md: a normal form field. */
  size?: "sm" | "md";
  /** A line icon inside the field, before the value. */
  icon?: ReactNode;
  className?: string;
}

const POP = { type: "spring", stiffness: 520, damping: 36, mass: 0.6 } as const;

/**
 * A dropdown that replaces the browser's native select: a field-styled button opening a floating
 * list, with check marks, icons and hints. Keyboard: arrows and Home/End move, Enter or Space
 * picks, Escape closes, letters jump. With `name` it posts like a native select.
 */
export function Select({ options, value, defaultValue, onChange, name, required, placeholder = "Choose…", id, size = "md", icon, className = "", ...aria }: SelectProps) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const reduce = useReducedMotion();
  const autoId = useId();
  const listId = `${autoId}-list`;
  const selectedIndex = options.findIndex((o) => o.value === current);
  const selected = options[selectedIndex];

  const place = useCallback(() => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const want = Math.min(320, options.length * 38 + 12);
    const up = window.innerHeight - r.bottom < want + 12 && r.top > want + 12;
    setRect({ left: r.left, top: up ? r.top - 6 : r.bottom + 6, width: r.width, up });
  }, [options.length]);

  const openList = () => {
    place();
    setActive(selectedIndex >= 0 && !options[selectedIndex]?.disabled ? selectedIndex : edgeIndex(options, "first"));
    setOpen(true);
  };
  const close = (focus = true) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  const choose = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    if (value === undefined) setInner(o.value);
    if (o.value !== current) onChange?.(o.value);
    close();
  };

  useLayoutEffect(() => {
    if (!open) return;
    const onMove = () => place();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!trigger.current?.contains(t) && !list.current?.contains(t)) close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (open && active >= 0) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function onKeyDown(e: React.KeyboardEvent) {
    const key = e.key;
    if (!open) {
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " ") {
        e.preventDefault();
        openList();
      }
      return;
    }
    const moves: Record<string, () => number> = {
      ArrowDown: () => stepIndex(options, active, 1),
      ArrowUp: () => stepIndex(options, active, -1),
      Home: () => edgeIndex(options, "first"),
      End: () => edgeIndex(options, "last"),
    };
    if (moves[key]) {
      e.preventDefault();
      setActive(moves[key]());
    } else if (key === "Enter" || key === " ") {
      e.preventDefault();
      choose(active);
    } else if (key === "Escape") {
      e.preventDefault();
      close();
    } else if (key === "Tab") {
      setOpen(false);
    } else if (key.length === 1 && /\S/.test(key)) {
      const now = Date.now();
      typed.current = { text: now - typed.current.at > 700 ? key : typed.current.text + key, at: now };
      const at = matchIndex(options, typed.current.text, active);
      if (at >= 0) setActive(at);
    }
  }

  const height = size === "sm" ? "h-8 text-[0.8125rem]" : "h-[2.375rem] text-sm";

  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={aria["aria-label"]}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        data-open={open || undefined}
        className={`field select-trigger flex items-center gap-2 !py-0 text-left ${height} ${className}`}
      >
        {icon && <span className="shrink-0 text-muted [&>svg]:size-[15px]">{icon}</span>}
        {selected?.icon && <span className="shrink-0 [&>svg]:size-[15px]">{selected.icon}</span>}
        <span className={`min-w-0 flex-1 truncate ${selected && selected.value !== "" ? "" : "text-muted"}`}>{selected?.label ?? placeholder}</span>
        <ChevronsIcon width={14} height={14} className="shrink-0 text-muted" />
      </button>
      {name !== undefined && (
        <input
          tabIndex={-1}
          aria-hidden
          name={name}
          value={current}
          required={required}
          onChange={() => {}}
          onInvalid={() => trigger.current?.focus()}
          className="pointer-events-none absolute size-px opacity-0"
        />
      )}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && rect && (
              <motion.ul
                ref={list}
                id={listId}
                role="listbox"
                aria-label={aria["aria-label"]}
                tabIndex={-1}
                initial={reduce ? false : { opacity: 0, y: rect.up ? 4 : -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: rect.up ? 4 : -4, scale: 0.98, transition: { duration: 0.12 } }}
                transition={POP}
                style={{ position: "fixed", left: rect.left, top: rect.top, minWidth: Math.max(rect.width, 180), transformOrigin: rect.up ? "bottom" : "top", translate: rect.up ? "0 -100%" : undefined }}
                className="card z-[60] max-h-80 overflow-auto p-1 !shadow-[var(--shadow-pop)]"
              >
                {options.map((o, i) => (
                  <li
                    key={o.value}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={o.value === current}
                    aria-disabled={o.disabled || undefined}
                    onPointerMove={() => !o.disabled && setActive(i)}
                    onClick={() => choose(i)}
                    className={`flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors ${o.disabled ? "text-muted/70" : i === active ? "bg-[var(--nav-hover)]" : ""}`}
                  >
                    {o.icon && <span className="shrink-0 text-muted [&>svg]:size-[15px]">{o.icon}</span>}
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate ${o.value === current ? "font-medium" : ""}`}>{o.label}</span>
                      {o.hint && <span className="block truncate text-xs text-muted">{o.hint}</span>}
                    </span>
                    <CheckIcon width={14} height={14} className={`shrink-0 ${o.value === current ? "text-ink" : "invisible"}`} />
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
