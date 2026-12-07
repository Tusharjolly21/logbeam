"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useOptimistic, useState, useTransition } from "react";
import { Switch } from "@/components/switch";
import { setReport } from "./actions";

/** One report's switch. Flips at once and saves in the background; flips back with a note if saving fails. */
export function ReportSwitch({ siteId, siteName, frequency, initial }: { siteId: string; siteName: string; frequency: "weekly" | "monthly"; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [shown, setShown] = useOptimistic(on);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = (next: boolean) =>
    start(async () => {
      setError(null);
      setShown(next);
      const r = await setReport(siteId, frequency, next);
      if (r.ok) setOn(next);
      else setError(r.error);
    });

  return (
    <span className="relative inline-flex flex-col items-center">
      <Switch checked={shown} onChange={toggle} disabled={pending} label={`${frequency === "weekly" ? "Weekly" : "Monthly"} report for ${siteName}`} />
      <AnimatePresence>
        {error && (
          <motion.span
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute top-full mt-1 w-40 text-center text-[0.6875rem] leading-snug text-critical"
          >
            {error}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
