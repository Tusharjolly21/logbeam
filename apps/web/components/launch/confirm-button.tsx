"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

/**
 * A submit button that asks once more in place ("End now?" → "Yes, end it") instead of a browser dialog. The
 * question springs in and goes away by itself after a few seconds.
 */
export function ConfirmButton({ children, confirm, tone = "default" }: { children: ReactNode; confirm: string; tone?: "default" | "critical" }) {
  const reduce = useReducedMotion();
  const [asking, setAsking] = useState(false);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!asking) return;
    const id = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(id);
  }, [asking]);
  const cls = `btn btn-sm ${tone === "critical" && asking ? "!border-critical/40 !bg-critical/10 !text-critical" : ""}`;
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {asking ? (
        <motion.button key="yes" type="submit" disabled={pending} className={cls} initial={reduce ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 520, damping: 30 }}>
          {confirm}
        </motion.button>
      ) : (
        <motion.button key="ask" type="button" className={cls} onClick={() => setAsking(true)} initial={reduce ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 520, damping: 30 }}>
          {children}
        </motion.button>
      )}
    </AnimatePresence>
  );
}
