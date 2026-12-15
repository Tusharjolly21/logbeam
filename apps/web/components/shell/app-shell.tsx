import type { ReactNode } from "react";
import { auth, currentSession } from "@/lib/auth";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { sites as siteRegistry } from "@/lib/sites";
import { CommandPalette } from "../command-palette";
import { Logo } from "../logo";
import { SiteIcon } from "../site-icon";
import { SiteSwitcher } from "../site-switcher";
import { ThemeToggle } from "../theme-toggle";
import { UserMenu } from "../user-menu";
import { BAR_CONTROL, BAR_GLYPH } from "@/lib/ui/top-bar";
import { ShellFrame } from "./shell-frame";
import { OwnNetworkPing } from "./own-network-ping";
import { SidebarNav } from "./sidebar-nav";

type SiteRef = { id: string; name: string; domain: string };

/**
 * Signed-in page frame: the sidebar (logo, site switcher, search, the site's pages, settings and
 * your account) beside the page. `site` is the site being looked at; null on workspace pages.
 */
export async function AppShell({
  email,
  site,
  status,
  nav,
  children,
}: {
  email: string;
  site: SiteRef | null;
  /** Small chips under the site switcher: install state, visitors online. */
  status?: ReactNode;
  /** Sidebar body for pages that are not a site's. */
  nav?: ReactNode;
  children: ReactNode;
}) {
  const session = await currentSession();
  const [workspaces, siteList] = session ? await Promise.all([auth().service.workspacesFor(session.user.id), siteRegistry().list(session.workspace.id)]) : [[], []];
  const all: SiteRef[] = siteList.map((s) => ({ id: s.id, name: s.name, domain: s.domain }));
  const remote = remoteIconsEnabled();
  const palette = (trigger: "row" | "button") => session && <CommandPalette sites={all} canEdit={session.workspace.role !== "viewer"} remoteIcons={remote} trigger={trigger} />;

  const account = <UserMenu variant="row" email={email} userId={session?.user.id} name={session?.user.name} workspaces={workspaces} currentWorkspaceId={session?.workspace.id} />;

  const sidebar = (
    <div className="flex h-full flex-col gap-3 px-3 pb-3 pt-3.5">
      <div className="flex h-8 items-center justify-between pl-2 pr-1">
        <Logo />
        <span className="max-lg:hidden">
          <ThemeToggle quiet />
        </span>
      </div>
      <div className="space-y-2">
        <SiteSwitcher current={site} sites={all} variant="block" />
        {status && <div className="flex flex-wrap items-center gap-1.5 px-1 empty:hidden">{status}</div>}
      </div>
      <div>{palette("row")}</div>
      {site ? <SidebarNav siteId={site.id} /> : (nav ?? <div className="flex-1" />)}
      {account}
    </div>
  );


  const mobileBar = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
        {site ? <SiteIcon domain={site.domain} size={BAR_CONTROL} glyph={BAR_GLYPH} remote={remote} /> : null}
        <span className="truncate">{site?.name ?? "LogBeam"}</span>
      </span>
      <span className="flex items-center gap-2">
        {palette("button")}
        <ThemeToggle />
      </span>
    </>
  );

  return (
    <ShellFrame sidebar={sidebar} mobileBar={mobileBar}>
      {session && <OwnNetworkPing />}
      {children}
    </ShellFrame>
  );
}
