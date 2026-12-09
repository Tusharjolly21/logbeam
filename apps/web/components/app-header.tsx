import type { ReactNode } from "react";
import { IconTile } from "./icon-tile";
import { AppShell } from "./shell/app-shell";
import { WorkspaceNav } from "./shell/workspace-nav";
import { Skeleton } from "./skeleton";

/**
 * Frame of the pages that are not a site's (All websites, members, billing, account...): the
 * sidebar with the workspace pages beside the page. `width` narrows the content, centred.
 */
export async function WorkspaceShell({ email, width, children }: { email: string; width?: string; children: ReactNode }) {
  return (
    <AppShell email={email} site={null} nav={<WorkspaceNav />}>
      {width ? <div className={`${width} mx-auto`}>{children}</div> : children}
    </AppShell>
  );
}

/** Title block for pages that are not a site section (billing, AI access, add a site). */
export function PageTitle({ title, icon, children }: { title: string; /** A line icon on a quiet tile before the title. */ icon?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="flex items-center gap-3 text-[1.375rem] font-semibold leading-tight tracking-[-0.02em]">
        {icon && <IconTile size="md">{icon}</IconTile>}
        {title}
      </h1>
      {children && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

/** The frame while a page is still loading: the sidebar's place, then the page skeleton. */
export function ShellSkeleton({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <aside className="shell-sidebar max-lg:hidden" aria-hidden>
        <div className="space-y-3 px-4 pt-4">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-11 w-full !rounded-xl" />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-6 w-3/4" />
          ))}
        </div>
      </aside>
      <div className="shell-main">
        <div className="shell-canvas">{children}</div>
      </div>
    </div>
  );
}
