import Link from "next/link";
import type { ReactNode } from "react";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { ArrowLeftIcon, EyeIcon } from "../icons";
import { Logo } from "../logo";
import { SiteIcon } from "../site-icon";
import { ThemeToggle } from "../theme-toggle";
import { BAR_CONTROL, BAR_GLYPH } from "@/lib/ui/top-bar";
import { ShellFrame } from "./shell-frame";
import { SidebarNav } from "./sidebar-nav";
import { LAUNCH } from "@/lib/marketing/launch";

type DemoSite = { id: string; name: string; domain: string };

/**
 * The public demo's frame: the app's sidebar with every report, but no site switcher, settings or
 * account. Its foot asks the visitor to start a trial, or takes a signed-in visitor back to their sites.
 */
export function DemoShell({ site, signedIn, children }: { site: DemoSite; signedIn: boolean; children: ReactNode }) {
  const remote = remoteIconsEnabled();

  const sidebar = (
    <div className="flex h-full flex-col gap-3 px-3 pb-3 pt-3.5">
      <div className="flex h-8 items-center justify-between pl-2 pr-1">
        <Logo href="/" />
        <span className="max-lg:hidden">
          <ThemeToggle quiet />
        </span>
      </div>
      <div className="flex items-center gap-2.5 rounded-xl border border-line/80 bg-surface-1 px-2 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <SiteIcon domain={site.domain} size={28} remote={remote} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[0.8125rem] font-semibold">{site.name}</span>
          <span className="block truncate text-xs text-muted">Live demo</span>
        </span>
      </div>
      <SidebarNav siteId={site.id} settings={false} />
      <DemoInvite signedIn={signedIn} />
    </div>
  );

  const mobileBar = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <SiteIcon domain={site.domain} size={BAR_CONTROL} glyph={BAR_GLYPH} remote={remote} />
        <span className="truncate">{site.name}</span>
      </span>
      <span className="flex items-center gap-2">
        <ThemeToggle />
        {!signedIn && (
          <Link href={LAUNCH.href} className="btn btn-primary btn-sm h-9 whitespace-nowrap">
            {LAUNCH.compactLabel}
          </Link>
        )}
      </span>
    </>
  );

  return (
    <ShellFrame sidebar={sidebar} mobileBar={mobileBar}>
      <DemoNotice />
      {children}
    </ShellFrame>
  );
}

/** The sidebar's foot: a quiet card with the next step. */
function DemoInvite({ signedIn }: { signedIn: boolean }) {
  if (signedIn)
    return (
      <Link href="/dashboard" className="btn btn-sm h-9 w-full justify-center">
        <ArrowLeftIcon width={14} height={14} /> Back to your sites
      </Link>
    );
  return (
    <div className="rounded-xl border border-line/80 bg-surface-1 p-3">
      <p className="text-[0.8125rem] font-semibold">See your own site here</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">{LAUNCH.demoLine}</p>
      <Link href={LAUNCH.href} className="btn btn-primary btn-sm mt-3 h-8 w-full justify-center">
        {LAUNCH.label}
      </Link>
      <Link href="/login" className="mt-2 block text-center text-xs text-muted transition-colors hover:text-ink">
        Sign in
      </Link>
    </div>
  );
}

/** One line over every demo page, so nobody mistakes the sample numbers for a real site's. */
function DemoNotice() {
  return (
    <p role="note" className="mb-4 flex items-center gap-2 rounded-xl border border-line/70 bg-surface-1 px-3 py-2 text-[0.8125rem] text-muted">
      <EyeIcon width={15} height={15} className="shrink-0" />
      <span>
        <span className="font-medium text-ink">Live demo.</span> Sample data for a made-up app, so click around freely. Nothing here can be changed.
      </span>
    </p>
  );
}
