"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** The workspace and account pages, as one row of tabs styled like the tabs under a site. */
export const SETTINGS_TABS: { href: string; label: string }[] = [
  { href: "/settings/members", label: "Members" },
  { href: "/billing", label: "Billing" },
  { href: "/settings/ai-access", label: "AI access" },
  { href: "/settings/notifications", label: "Notifications" },
  { href: "/settings/account", label: "Account" },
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
            className={`relative shrink-0 rounded-full px-3.5 py-1.5 font-medium transition-colors ${active ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {active && (
              <motion.span
                layoutId="settings-tab-pill"
                aria-hidden
                className="absolute inset-0 rounded-full bg-tray"
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38, mass: 0.8 }}
              />
            )}
            <span className="relative">{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
