"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, SVGProps } from "react";
import { BellIcon, CardIcon, PeopleIcon, PersonIcon, SparkleIcon } from "./icons";

/** The workspace and account pages, as one row of tabs styled like the tabs under a site. */
export const SETTINGS_TABS: { href: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { href: "/settings/members", label: "Members", icon: PeopleIcon },
  { href: "/billing", label: "Billing", icon: CardIcon },
  { href: "/settings/ai-access", label: "AI access", icon: SparkleIcon },
  { href: "/settings/notifications", label: "Notifications", icon: BellIcon },
  { href: "/settings/account", label: "Account", icon: PersonIcon },
];

export function SettingsTabs() {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  return (
    <nav aria-label="Settings" className="-mx-4 mb-6 flex gap-1 overflow-x-auto px-4 pb-1 text-sm [scrollbar-width:none] sm:mx-0 sm:px-0">
      {SETTINGS_TABS.map((t) => {
        const active = pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`relative shrink-0 rounded-full px-3 py-1.5 font-medium transition-colors ${active ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {active && (
              <motion.span
                layoutId="settings-tab-pill"
                aria-hidden
                className="absolute inset-0 rounded-full bg-tray"
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38, mass: 0.8 }}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              <t.icon width={14} height={14} className={`shrink-0 transition-colors ${active ? "text-accent" : ""}`} aria-hidden />
              {t.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
