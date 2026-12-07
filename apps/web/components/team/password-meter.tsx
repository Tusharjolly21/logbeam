"use client";

import { motion, useReducedMotion } from "framer-motion";

/** 0 (empty) to 4 (strong): length first, then variety of characters. Rough, for guidance only. */
export function passwordScore(pw: string): number {
  if (!pw) return 0;
  if (pw.length < 10) return 1;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  let score = 2;
  if (pw.length >= 14 || kinds >= 3) score++;
  if (pw.length >= 18 || (pw.length >= 12 && kinds >= 3)) score++;
  return Math.min(score, 4);
}

const WORDS = ["10+ characters", "Too short", "Okay", "Good", "Strong"];
const TONES = ["var(--border)", "var(--critical)", "var(--tone-orange)", "var(--tone-blue)", "var(--good)"];
const SPRING = { type: "spring", stiffness: 420, damping: 26 } as const;

/** Four segments that fill with a spring as the password gets stronger, and a word for it. */
export function PasswordMeter({ password }: { password: string }) {
  const score = passwordScore(password);
  const reduce = useReducedMotion();
  return (
    <div className="mt-2 flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-tray">
            <motion.span
              className="block h-full origin-left rounded-full"
              initial={false}
              animate={{ scaleX: score >= i ? 1 : 0, backgroundColor: TONES[score] }}
              transition={reduce ? { duration: 0 } : { ...SPRING, delay: score >= i ? (i - 1) * 0.04 : 0 }}
            />
          </span>
        ))}
      </div>
      <span className="w-24 text-right text-xs font-medium text-muted">{WORDS[score]}</span>
    </div>
  );
}
