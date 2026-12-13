"use client";

import { usePathname } from "next/navigation";
import { ChartIcon, CoinIcon, GridIcon, InboxIcon, PeopleIcon, PulseIcon, ServerIcon } from "../icons";
import type { NavIcon } from "../shell/nav";
import { NavLink } from "../shell/nav-link";

interface AdminLink {
  href: string;
  label: string;
  icon: NavIcon;
}

/** The admin area's sidebar. Add a page here and it shows in the sidebar and the phone menu. */
export const ADMIN_NAV: { label: string | null; items: AdminLink[] }[] = [
  {
    label: "Admin",
    items: [
      { href: "/admin", label: "Overview", icon: ChartIcon },
      { href: "/admin/accounts", label: "Accounts", icon: PeopleIcon },
      { href: "/admin/revenue", label: "Revenue", icon: CoinIcon },
      { href: "/admin/usage", label: "Usage", icon: PulseIcon },
      { href: "/admin/health", label: "System health", icon: ServerIcon },
      { href: "/admin/waitlist", label: "Waitlist", icon: InboxIcon },
    ],
  },
  {
    label: "Your workspace",
    items: [{ href: "/dashboard", label: "Your websites", icon: GridIcon }],
  },
];

export function isAdminLinkActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return false;
  if (href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Admin"
      className="min-h-0 flex-1 space-y-5 overflow-y-auto"
    >
      {ADMIN_NAV.map((g) => (
        <div key={g.label ?? "main"}>
          {g.label && <p className="nav-label">{g.label}</p>}
          <ul className="space-y-px">
            {g.items.map((l) => (
              <li key={l.href}>
                <NavLink
                  href={l.href}
                  label={l.label}
                  icon={l.icon}
                  active={isAdminLinkActive(pathname, l.href)}
                  group="admin"
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
