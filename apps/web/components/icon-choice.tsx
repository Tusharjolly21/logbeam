"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useId, type ReactNode } from "react";

export interface IconChoiceOption<K extends string> {
  key: K;
  /** Spoken and shown on hover: "Show", "Hide". */
  label: string;
  icon: ReactNode;
}

const SPRING = { type: "spring", stiffness: 600, damping: 38, mass: 0.7 } as const;

/**
 * A row of small icon buttons, one of them chosen, on a quiet tray: the chosen one sits on a raised tile that springs
 * between them. For per-row choices (show or hide, allow or block) where words would crowd the row.
 */
export function IconChoice<K extends string>({ label, options, value, onChange, disabled = false }: { label: string; options: readonly IconChoiceOption<K>[]; value: K; onChange: (key: K) => void; disabled?: boolean }) {
  const scope = useId();
  const reduce = useReducedMotion();
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex shrink-0 items-center gap-0.5 rounded-[10px] border border-line bg-[var(--surface-2)] p-0.5 ${disabled ? "opacity-50" : ""}`}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.label}
            title={o.label}
            disabled={disabled}
            onClick={() => !on && onChange(o.key)}
            className={`relative flex h-7 w-7 items-center justify-center rounded-[8px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed ${on ? "text-[var(--text-primary)]" : "text-muted hover:text-[var(--text-primary)]"}`}
          >
            {on && (
              <motion.span
                layoutId={`${scope}-pill`}
                transition={reduce ? { duration: 0 } : SPRING}
                className="absolute inset-0 rounded-[8px] bg-[var(--surface-1)] shadow-[0_0_0_1px_var(--border),0_1px_2px_rgba(0,0,0,0.12)]"
                aria-hidden
              />
            )}
            <span className="relative">{o.icon}</span>
          </button>
        );
      })}
    </div>
  );
}
