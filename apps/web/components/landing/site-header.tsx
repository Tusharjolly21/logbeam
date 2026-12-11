"use client";

import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { NAV } from "@/lib/marketing/content";
import { Logo } from "../logo";
import { ThemeToggle } from "../theme-toggle";
import { LAUNCH } from "@/lib/marketing/launch";

const SHEET = { type: "spring", stiffness: 420, damping: 34 } as const;

/**
 * The landing page's top bar. Clear over the hero, it gains the app's frosted bar and hairline once
 * the page scrolls. On small screens the section links fold into a sheet that springs down.
 */
export function SiteHeader() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 8));

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const solid = scrolled || open;
  return (
    <header
      className={`sticky top-0 z-40 border-b transition-[background-color,border-color,backdrop-filter] duration-300 ${
        solid ? "border-line/70 bg-[var(--header-bg)] backdrop-blur-xl" : "border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Logo href="/" />
          <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:text-ink">
                {n.label}
              </a>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="btn btn-sm hidden h-9 sm:inline-flex">
            Sign in
          </Link>
          <Link href={LAUNCH.href} className="btn btn-primary btn-sm hidden h-9 sm:inline-flex">
            {LAUNCH.label}
          </Link>
          <button
            type="button"
            className="btn btn-sm size-9 !px-0 md:hidden"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden>
              <motion.path animate={open ? { d: "M3.5 3.5l9 9" } : { d: "M2.5 5h11" }} transition={reduce ? { duration: 0 } : SHEET} />
              <motion.path animate={open ? { d: "M3.5 12.5l9-9" } : { d: "M2.5 11h11" }} transition={reduce ? { duration: 0 } : SHEET} />
            </svg>
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="site-menu"
            key="menu"
            initial={reduce ? false : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={SHEET}
            className="border-t border-line/70 px-4 pb-5 pt-2 md:hidden"
          >
            <nav aria-label="Sections" className="flex flex-col">
              {NAV.map((n) => (
                <a key={n.href} href={n.href} onClick={() => setOpen(false)} className="border-b border-line/60 py-3 text-[0.95rem] font-medium">
                  {n.label}
                </a>
              ))}
            </nav>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link href="/login" className="btn">
                Sign in
              </Link>
              <Link href={LAUNCH.href} className="btn btn-primary">
                {LAUNCH.label}
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
