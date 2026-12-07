"use client";

import { motion, useReducedMotion } from "framer-motion";

const POP = { type: "spring", stiffness: 600, damping: 22 } as const;

/**
 * Seats as a row of slots: members filled, open invitations outlined, free seats empty. Each
 * slot pops in with a small overshoot. Plans with many seats (or none) show the count only.
 */
export function SeatMeter({ members, pending, limit }: { members: number; pending: number; limit: number | null }) {
  const reduce = useReducedMotion();
  const used = members + pending;
  const caption = limit === null ? `${used} ${used === 1 ? "person" : "people"}` : `${used} of ${limit} seats`;
  if (limit === null || limit > 12) {
    return <span className="tabular text-sm text-muted">{caption}</span>;
  }
  return (
    <div className="flex items-center gap-3" role="img" aria-label={`${caption} used: ${members} joined, ${pending} invited`}>
      <div className="flex gap-1">
        {Array.from({ length: limit }, (_, i) => {
          const kind = i < members ? "member" : i < used ? "pending" : "free";
          return (
            <motion.span
              key={i}
              initial={reduce ? false : { scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ ...POP, delay: reduce ? 0 : i * 0.035 }}
              className={`block size-2.5 rounded-full ${
                kind === "member" ? "bg-accent" : kind === "pending" ? "border-[1.5px] border-accent bg-accent/15" : "bg-tray ring-1 ring-inset ring-line"
              }`}
            />
          );
        })}
      </div>
      <span className="tabular text-sm text-muted">{caption}</span>
    </div>
  );
}
