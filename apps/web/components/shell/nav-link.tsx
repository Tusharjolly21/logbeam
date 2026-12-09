"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import type { NavIcon } from "./nav";

const PILL = { type: "spring", stiffness: 520, damping: 40, mass: 0.7 } as const;

/** One sidebar row. The raised pill behind the current row slides between rows sharing `group`. */
export function NavLink({ href, label, icon: Icon, active, group }: { href: string; label: string; icon: NavIcon; active: boolean; /** Rows with the same group share one sliding pill. */ group: string }) {
  const reduce = useReducedMotion();
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className="nav-item group">
      {active && <motion.span layoutId={`nav-pill-${group}`} aria-hidden className="nav-pill" transition={reduce ? { duration: 0 } : PILL} />}
      <Icon width={16} height={16} className="relative shrink-0" aria-hidden />
      <span className="relative truncate">{label}</span>
    </Link>
  );
}
