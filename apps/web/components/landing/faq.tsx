"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useId, useState } from "react";
import { FAQ, type IconName } from "@/lib/marketing/content";
import { IconTile } from "../icon-tile";
import { Icon } from "./icon";

const OPEN = { type: "spring", stiffness: 260, damping: 30, mass: 0.8 } as const;

/**
 * Questions that open one at a time. The answer's height springs open and the plus turns into a
 * cross. Answers stay in the page for search engines and screen readers via a hidden copy until
 * opened, and every question is a real button with aria-expanded.
 */
export function Faq({ items = FAQ, className = "mt-14" }: { items?: readonly { icon: IconName; q: string; a: string }[]; className?: string }) {
  const [open, setOpen] = useState<number | null>(0);
  const reduce = useReducedMotion();
  const base = useId();
  return (
    <div className={`tray mx-auto max-w-3xl ${className}`}>
      <ul className="tray-body divide-y divide-line">
        {items.map((f, i) => {
          const isOpen = open === i;
          const panel = `${base}-a${i}`;
          return (
            <li key={f.q}>
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panel}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center gap-4 px-5 py-4 text-left font-medium sm:px-6"
                >
                  <IconTile size="sm" className={`transition-colors duration-300 ${isOpen ? "!text-accent" : ""}`}>
                    <Icon name={f.icon} />
                  </IconTile>
                  <span className="flex-1">{f.q}</span>
                  <motion.svg
                    viewBox="0 0 16 16"
                    width={16}
                    height={16}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    className="shrink-0 text-muted"
                    animate={{ rotate: isOpen ? 45 : 0 }}
                    transition={reduce ? { duration: 0 } : OPEN}
                    aria-hidden
                  >
                    <path d="M8 3v10M3 8h10" />
                  </motion.svg>
                </button>
              </h3>
              <AnimatePresence initial={false}>
                {isOpen ? (
                  <motion.div
                    id={panel}
                    key="a"
                    initial={reduce ? false : { height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    transition={OPEN}
                    className="overflow-hidden"
                  >
                    <p className="pb-6 pl-5 pr-5 leading-relaxed text-muted sm:pl-[4.25rem] sm:pr-7">{f.a}</p>
                  </motion.div>
                ) : (
                  <div id={panel} key="hidden" hidden>
                    {f.a}
                  </div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
