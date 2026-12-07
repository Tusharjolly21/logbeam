"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform, type AnimationPlaybackControls } from "framer-motion";
import { useRef, useState, type KeyboardEvent } from "react";

const SPRING_BACK = { type: "spring", stiffness: 380, damping: 30 } as const;

/**
 * A destructive button you press and hold until it fills, so it never fires by accident.
 * Letting go early springs the fill back. Works with the pointer and with Space or Enter held
 * down. When it completes it submits its form (or calls `onConfirm`).
 */
export function HoldButton({
  label,
  holdingLabel = "Keep holding…",
  busyLabel = "Working…",
  busy = false,
  disabled = false,
  holdMs = 1300,
  onConfirm,
}: {
  label: string;
  holdingLabel?: string;
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  holdMs?: number;
  onConfirm?: () => void;
}) {
  const progress = useMotionValue(0);
  const clipPath = useTransform(progress, (p) => `inset(0 ${(1 - p) * 100}% 0 0)`);
  const ref = useRef<HTMLButtonElement>(null);
  const run = useRef<AnimationPlaybackControls | null>(null);
  const [holding, setHolding] = useState(false);
  const reduce = useReducedMotion();

  function start() {
    if (disabled || busy || run.current) return;
    setHolding(true);
    run.current = animate(progress, 1, {
      duration: ((1 - progress.get()) * holdMs) / 1000,
      ease: "linear",
      onComplete: () => {
        run.current = null;
        setHolding(false);
        if (onConfirm) onConfirm();
        else ref.current?.form?.requestSubmit();
      },
    });
  }
  function stop() {
    if (!run.current) return;
    run.current.stop();
    run.current = null;
    setHolding(false);
    animate(progress, 0, reduce ? { duration: 0 } : SPRING_BACK);
  }
  const key = (down: boolean) => (e: KeyboardEvent) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (down && !e.repeat) start();
    if (!down) stop();
  };

  return (
    <motion.button
      ref={ref}
      type="button"
      disabled={disabled || busy}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={key(true)}
      onKeyUp={key(false)}
      onContextMenu={(e) => e.preventDefault()}
      whileTap={reduce ? undefined : { scale: 0.97 }}
      aria-label={`${label}. Press and hold to confirm.`}
      className="relative inline-flex select-none items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-critical/40 bg-surface-1 px-4 py-2.5 text-sm font-semibold text-critical transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-critical/40 disabled:opacity-60"
    >
      <span className="relative">{busy ? busyLabel : holding ? holdingLabel : label}</span>
      {/* The filled copy: red with white text, revealed from the left as the hold progresses. */}
      <motion.span aria-hidden style={{ clipPath }} className="absolute inset-0 flex items-center justify-center bg-critical text-white">
        {busy ? busyLabel : holding ? holdingLabel : label}
      </motion.span>
    </motion.button>
  );
}
