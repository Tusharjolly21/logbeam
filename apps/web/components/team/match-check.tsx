"use client";

import { AnimatePresence, motion } from "framer-motion";

/** A green check, inside the right end of a field, that springs in once two passwords match. */
export function MatchCheck({ show }: { show: boolean }) {
  return (
    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
      <AnimatePresence>
        {show && (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 600, damping: 20 }}
            className="flex size-5 items-center justify-center rounded-full bg-good text-white"
            role="img"
            aria-label="Passwords match"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m3.5 8.5 3 3 6-7" />
            </svg>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
