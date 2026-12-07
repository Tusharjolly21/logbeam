"use client";

import { motion, useReducedMotion } from "framer-motion";

const SPRING = { type: "spring", stiffness: 700, damping: 38 } as const;

/** An on/off switch: the knob springs across and the track fills with the accent. */
export function Switch({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "justify-end bg-accent" : "justify-start bg-line-strong"
      }`}
    >
      <motion.span
        layout
        transition={reduce ? { duration: 0 } : SPRING}
        whileTap={reduce || disabled ? undefined : { width: 22 }}
        className="block h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25),0_0_0_0.5px_rgba(0,0,0,0.04)]"
        aria-hidden
      />
    </button>
  );
}
