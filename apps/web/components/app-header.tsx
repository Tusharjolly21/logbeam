import type { ReactNode } from "react";
import { auth, currentSession } from "@/lib/auth";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { sites } from "@/lib/sites";
import { CommandPalette } from "./command-palette";
import { Logo } from "./logo";
import { Skeleton } from "./skeleton";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";
import { IconTile } from "./icon-tile";

/**
 * Top bar shared by every signed-in page. It sticks to the top and blurs what scrolls under it.
 * `children` is the breadcrumb after the logo (site switcher, page name...).
 */
export async function AppHeader({ email, children }: { email: string; children?: ReactNode }) {
  const session = await currentSession();
  const [workspaces, siteList] = session ? await Promise.all([auth().service.workspacesFor(session.user.id), sites().list(session.workspace.id)]) : [[], []];
  const paletteSites = siteList.map((s) => ({ id: s.id, name: s.name, domain: s.domain }));
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-[var(--header-bg)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <Logo collapse={!!children} />
          {children && (
            <>
              <span className="hidden select-none text-line-strong sm:inline" aria-hidden>
                /
              </span>
              <div className="flex min-w-0 items-center gap-2">{children}</div>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {session && <CommandPalette sites={paletteSites} canEdit={session.workspace.role !== "viewer"} remoteIcons={remoteIconsEnabled()} />}
          <ThemeToggle />
          <UserMenu email={email} userId={session?.user.id} name={session?.user.name} workspaces={workspaces} currentWorkspaceId={session?.workspace.id} />
        </div>
      </div>
    </header>
  );
}

/** Page frame under the header: width, padding and the page title row. */
export function PageContainer({ children, width = "max-w-6xl" }: { children: ReactNode; width?: string }) {
  // The outer box lines content up with the header; `width` only narrows it, from the left.
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      <div className={width}>{children}</div>
    </div>
  );
}

/** Title block for pages that are not a site section (billing, AI access, add a site). */
export function PageTitle({ title, icon, children }: { title: string; /** A line icon on a tile before the title. */ icon?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="flex items-center gap-3 font-display text-[1.75rem] font-semibold leading-tight tracking-tight">
        {icon && (
          <IconTile size="lg" tone="accent">
            {icon}
          </IconTile>
        )}
        {title}
      </h1>
      {children && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

/** The header's frame while the signed-in user is still being looked up. */
export function AppHeaderSkeleton() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-[var(--header-bg)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Logo />
        <Skeleton className="size-9 !rounded-full" />
      </div>
    </header>
  );
}
