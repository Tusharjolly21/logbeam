import Link from "next/link";
import type { ReactNode } from "react";
import { EscapeTo } from "./escape-to";
import { CloseIcon } from "./icons";

interface DrawerProps {
  label: string;
  header: ReactNode;
  children: ReactNode;
}

/** The drawer's ×: a calm round button that stays the same size whatever the header holds. */
export const CLOSE_BUTTON = "icon-btn -mr-1.5 shrink-0 rounded-full [&>svg]:size-[18px]";

/**
 * A panel over the right side of the page, opened and closed by links (the state is in the URL),
 * so it is server-rendered, works without JavaScript and can be shared. Clicking the dimmed page
 * the × button or Escape follows `closeHref`. Client components that hold state the URL must not carry (a new
 * token's secret) pass `onClose` instead.
 */
export function Drawer({ label, header, children, ...close }: DrawerProps & ({ closeHref: string; onClose?: never } | { onClose: () => void; closeHref?: never })) {
  const backdrop = "fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]";
  return (
    <>
      {close.onClose ? (
        <button type="button" onClick={close.onClose} aria-label={`Close ${label.toLowerCase()}`} className={backdrop} />
      ) : (
        <Link href={close.closeHref} scroll={false} aria-label={`Close ${label.toLowerCase()}`} className={backdrop} />
      )}
      {close.onClose ? <EscapeTo layer="drawer" onEscape={close.onClose} /> : <EscapeTo layer="drawer" href={close.closeHref} />}
      <aside aria-label={label} className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col overflow-y-auto border-l border-line bg-surface-0 shadow-2xl">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface-0/95 px-5 py-4 backdrop-blur">
          <div className="min-w-0">{header}</div>
          {close.onClose ? (
            <button type="button" onClick={close.onClose} className={CLOSE_BUTTON} aria-label="Close" title="Close (Esc)">
              <CloseIcon />
            </button>
          ) : (
            <Link href={close.closeHref} scroll={false} className={CLOSE_BUTTON} aria-label="Close" title="Close (Esc)">
              <CloseIcon />
            </Link>
          )}
        </header>
        <div className="space-y-4 p-5">{children}</div>
      </aside>
    </>
  );
}
