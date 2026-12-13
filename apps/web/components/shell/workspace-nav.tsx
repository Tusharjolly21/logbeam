"use client";

import { usePathname } from "next/navigation";
import { AssistantIcon, BellIcon, CardIcon, GridIcon, PeopleIcon, PersonIcon, ShieldIcon } from "../icons";
import type { NavIcon } from "./nav";
import { NavLink } from "./nav-link";

interface WorkspaceLink {
  href: string;
  label: string;
  icon: NavIcon;
}

/** The sidebar on pages that are not a site's: every website, then the workspace and your account. */
export const WORKSPACE_NAV: { label: string | null; items: WorkspaceLink[] }[] = [
  { label: null, items: [{ href: "/dashboard", label: "All websites", icon: GridIcon }] },
  {
    label: "Workspace",
    items: [
      { href: "/settings/members", label: "Members", icon: PeopleIcon },
      { href: "/billing", label: "Billing", icon: CardIcon },
      { href: "/settings/ai-access", label: "AI access", icon: AssistantIcon },
      { href: "/settings/notifications", label: "Notifications", icon: BellIcon },
    ],
  },
  { label: "You", items: [{ href: "/settings/account", label: "Account", icon: PersonIcon }] },
];

/** Shown only to the people on LOGBEAM_ADMIN_EMAILS, at the bottom of the sidebar. */
export const ADMIN_GROUP: { label: string; items: WorkspaceLink[] } = { label: "LogBeam", items: [{ href: "/admin", label: "Admin", icon: ShieldIcon }] };

/** Whether `href` is the page shown: exact for All websites, the page or its sub-pages otherwise. */
export function isWorkspaceLinkActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function WorkspaceNav({ admin = false }: { /** Adds the Admin link (checked on the server). */ admin?: boolean }) {
  const pathname = usePathname();
  const groups = admin ? [...WORKSPACE_NAV, ADMIN_GROUP] : WORKSPACE_NAV;
  return (
    <nav aria-label="Workspace" className="min-h-0 flex-1 space-y-5 overflow-y-auto">
      {groups.map((g) => (
        <div key={g.label ?? "main"}>
          {g.label && <p className="nav-label">{g.label}</p>}
          <ul className="space-y-px">
            {g.items.map((l) => (
              <li key={l.href}>
                <NavLink href={l.href} label={l.label} icon={l.icon} active={isWorkspaceLinkActive(pathname, l.href)} group="workspace" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
