"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CloseIcon, MenuIcon } from "../icons";

/**
 * The app's frame: a sidebar beside the page. Below `lg` the sidebar leaves the screen and a slim
 * top bar takes its place, with a button that slides the sidebar back in over the page.
 */
export function ShellFrame({ sidebar, mobileBar, children }: { sidebar: ReactNode; /** Shown in the slim top bar on small screens, after the menu button. */ mobileBar: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // A pick in the sheet navigates; close it on arrival rather than on click, so the press still shows.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="shell">
      <aside id="app-sidebar" data-open={open || undefined} className="shell-sidebar" aria-label="Sidebar">
        <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="icon-btn absolute right-3 top-3 lg:hidden">
          <CloseIcon />
        </button>
        {sidebar}
      </aside>
      <button type="button" tabIndex={-1} aria-hidden data-open={open || undefined} className="shell-scrim" onClick={() => setOpen(false)} />
      <div className="shell-main">
        <div className="shell-topbar">
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} aria-controls="app-sidebar" aria-label="Open menu" className="icon-btn">
            <MenuIcon />
          </button>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">{mobileBar}</div>
        </div>
        <div className="shell-canvas">{children}</div>
      </div>
    </div>
  );
}
