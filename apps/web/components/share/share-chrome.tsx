import Link from "next/link";
import { EyeIcon, LockIcon } from "@/components/icons";
import { Logo, LogoMark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

/** The public page's bar: LogBeam's own mark and name, what this page is, and the theme. The site itself leads the page below. */
export function ShareHeader({ locked = false }: { locked?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-[var(--header-bg)] backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Logo href="/" />
          <span className="select-none text-line-strong" aria-hidden>
            /
          </span>
          <span className="inline-flex items-center gap-1.5 text-sm text-muted">
            {locked ? <LockIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />}
            {locked ? "Protected dashboard" : "Public dashboard"}
          </span>
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}

/** Who made the page: the LogBeam mark and name, quietly, with a way to get one. */
export function ShareFooter() {
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6">
      <div className="tray">
        <div className="tray-body flex flex-col items-start justify-between gap-4 px-6 py-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-[28%] bg-[var(--text-primary)] text-[var(--surface-1)]" aria-hidden>
              <LogoMark height="0.95rem" />
            </span>
            <div className="leading-snug">
              <p className="text-sm">
                Analytics by <span className="font-medium">LogBeam</span>
              </p>
              <p className="text-xs text-muted">No cookies, no personal data. Every number here is a count.</p>
            </div>
          </div>
          <Link href="/" className="btn btn-sm">
            Get your own dashboard
          </Link>
        </div>
      </div>
    </footer>
  );
}

/** The small credit in the corner of an embed. */
export function EmbedCredit() {
  return (
    <a href="/" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-md text-xs text-muted transition-colors hover:text-[var(--text-primary)]">
      <LogoMark height="0.75em" />
      LogBeam
    </a>
  );
}
