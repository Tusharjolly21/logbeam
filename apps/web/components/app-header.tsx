import type { ReactNode } from "react";
import { viewerIsAdmin } from "@/lib/admin/server";
import { AppShell } from "./shell/app-shell";
import { WorkspaceNav } from "./shell/workspace-nav";
import { Skeleton } from "./skeleton";

/**
 * Frame of the pages that are not a site's (All websites, members, billing, account...): the
 * sidebar with the workspace pages beside the page. `width` narrows the content, centred.
 */
export async function WorkspaceShell({ email, width, children }: { email: string; width?: string; children: ReactNode }) {
  return (
    <AppShell email={email} site={null} nav={<WorkspaceNav admin={await viewerIsAdmin()} />}>
      {width ? <div className={`${width} mx-auto`}>{children}</div> : children}
    </AppShell>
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
