"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { edgeIndex, filterOptions, matchIndex, stepIndex } from "@/lib/ui/listbox";
import { CheckIcon, ChevronsIcon, SearchIcon } from "./icons";

export interface SelectOption {
  value: string;
  label: string;
  /** A second, quieter line under the label. */
  hint?: string;
  /** A line icon or logo before the label. */
  icon?: ReactNode;
  disabled?: boolean;
  /** Draws a quiet line above this option, to set a group apart. */
  dividerBefore?: boolean;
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
  /** A search field at the top of the list, for long lists (time zones). Its text is the placeholder. */
  searchPlaceholder?: string;
  /**
   * Replaces the field-styled button with an inline one holding this content (a small label in running text).
   * `className` then styles the whole button.
   */
  trigger?: ReactNode;
  /** Tooltip of the button. */
  title?: string;
  /** Narrowest the floating list may be, for inline triggers narrower than their options. */
  listMinWidth?: number;
  /** A quiet note under the list. */
  footer?: ReactNode;
}

const POP = { type: "spring", stiffness: 520, damping: 36, mass: 0.6 } as const;

/**
 * A dropdown that replaces the browser's native select: a field-styled button opening a floating
 * list, with check marks, icons and hints. Keyboard: arrows and Home/End move, Enter or Space
 * picks, Escape closes, letters jump. With `name` it posts like a native select.
 */
export function Select({ options, value, defaultValue, onChange, name, required, placeholder = "Choose…", id, size = "md", icon, className = "", searchPlaceholder, trigger: inline, title, listMinWidth = 180, footer, ...aria }: SelectProps) {
  const searchable = searchPlaceholder !== undefined;
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const reduce = useReducedMotion();
  const autoId = useId();
  const listId = `${autoId}-list`;
  const selected = options.find((o) => o.value === current);
  // What the list shows: every option, or those matching the search.
  const shown = searchable && query ? filterOptions(options, query) : options;

  const place = useCallback(() => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const want = Math.min(footer ? 420 : 320, options.length * 38 + 12 + (searchable ? 48 : 0) + (footer ? 56 : 0));
    const up = window.innerHeight - r.bottom < want + 12 && r.top > want + 12;
    const width = Math.max(r.width, listMinWidth);
    // Kept inside the window when the button sits near its right edge.
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    setRect({ left, top: up ? r.top - 6 : r.bottom + 6, width, up });
  }, [options.length, searchable, listMinWidth, footer]);

  const openList = () => {
    place();
    setQuery("");
    const at = options.findIndex((o) => o.value === current);
    setActive(at >= 0 && !options[at]?.disabled ? at : edgeIndex(options, "first"));
    setOpen(true);
  };
  const close = (focus = true) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  const choose = (i: number) => {
    const o = shown[i];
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
      if (!trigger.current?.contains(t) && !pop.current?.contains(t)) close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (open && active >= 0) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  useEffect(() => {
    if (open && searchable) search.current?.focus();
  }, [open, searchable]);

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
      ArrowDown: () => stepIndex(shown, active, 1),
      ArrowUp: () => stepIndex(shown, active, -1),
      // In the search field Home and End move the caret, as in any text field.
      ...(searchable ? {} : { Home: () => edgeIndex(shown, "first"), End: () => edgeIndex(shown, "last") }),
    };
    if (moves[key]) {
      e.preventDefault();
      setActive(moves[key]());
    } else if (key === "Enter" || (key === " " && !searchable)) {
      e.preventDefault();
      choose(active);
    } else if (key === "Escape") {
      e.preventDefault();
      close();
    } else if (key === "Tab") {
      setOpen(false);
    } else if (!searchable && key.length === 1 && /\S/.test(key)) {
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
        title={title}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        data-open={open || undefined}
        className={inline !== undefined ? className : `field select-trigger flex items-center gap-2 !py-0 text-left ${height} ${className}`}
      >
        {inline !== undefined ? (
          inline
        ) : (
          <>
            {icon && <span className="shrink-0 text-muted [&>svg]:size-[15px]">{icon}</span>}
            {selected?.icon && <span className="shrink-0 [&>svg]:size-[15px]">{selected.icon}</span>}
            <span className={`min-w-0 flex-1 truncate ${selected && selected.value !== "" ? "" : "text-muted"}`}>{selected?.label ?? placeholder}</span>
            <ChevronsIcon width={14} height={14} className="shrink-0 text-muted" />
          </>
        )}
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
              <motion.div
                ref={pop}
                initial={reduce ? false : { opacity: 0, y: rect.up ? 4 : -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: rect.up ? 4 : -4, scale: 0.98, transition: { duration: 0.12 } }}
                transition={POP}
                style={{ position: "fixed", left: rect.left, top: rect.top, minWidth: rect.width, ...(inline !== undefined ? { width: rect.width } : {}), transformOrigin: rect.up ? "bottom" : "top", translate: rect.up ? "0 -100%" : undefined }}
                className={`card z-[60] flex ${footer ? "max-h-[26rem]" : "max-h-80"} flex-col overflow-hidden !shadow-[var(--shadow-pop)]`}
              >
                {searchable && (
                  <label className="flex shrink-0 items-center gap-2 border-b border-line px-3">
                    <SearchIcon width={15} height={15} className="shrink-0 text-muted" aria-hidden />
                    <input
                      ref={search}
                      type="text"
                      role="searchbox"
                      value={query}
                      placeholder={searchPlaceholder}
                      aria-label={searchPlaceholder}
                      aria-controls={listId}
                      aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                      onChange={(e) => {
                        const q = e.currentTarget.value;
                        setQuery(q);
                        setActive(edgeIndex(q ? filterOptions(options, q) : options, "first"));
                      }}
                      onKeyDown={onKeyDown}
                      autoComplete="off"
                      spellCheck={false}
                      className="select-search h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
                    />
                  </label>
                )}
              <ul ref={list} id={listId} role="listbox" aria-label={aria["aria-label"]} tabIndex={-1} className="min-h-0 flex-1 overflow-auto p-1">
                {searchable && shown.length === 0 && <li className="px-2.5 py-2 text-sm text-muted">Nothing matches “{query}”.</li>}
                {shown.map((o, i) => (
                  <li
                    key={o.value}
                    data-divider={(o.dividerBefore && i > 0) || undefined}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={o.value === current}
                    aria-disabled={o.disabled || undefined}
                    onPointerMove={() => !o.disabled && setActive(i)}
                    onClick={() => choose(i)}
                    className={`flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors data-[divider]:mt-[9px] data-[divider]:before:pointer-events-none data-[divider]:before:absolute data-[divider]:before:inset-x-1 data-[divider]:before:-top-[5px] data-[divider]:before:h-px data-[divider]:before:bg-line relative ${o.disabled ? "text-muted/70" : i === active ? "bg-[var(--nav-hover)]" : ""}`}
                  >
                    {o.icon && <span className="shrink-0 text-muted [&>svg]:size-[15px]">{o.icon}</span>}
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate ${o.value === current ? "font-medium" : ""}`}>{o.label}</span>
                      {o.hint && <span className="block truncate text-xs text-muted">{o.hint}</span>}
                    </span>
                    <CheckIcon width={14} height={14} className={`shrink-0 ${o.value === current ? "text-ink" : "invisible"}`} />
                  </li>
                ))}
              </ul>
              {footer && <div className="shrink-0 border-t border-line px-3 py-2.5 text-xs leading-relaxed text-muted">{footer}</div>}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
