import type { ReactNode } from "react";
import { LiveBadge } from "./live-badge";

/**
 * The first row of every page: its title on the left, the page's controls (date range, filter,
 * export) on the right. On a site's report pages the live "N online" pill sits beside the title. One row on wide screens; the controls wrap under the title on narrow ones.
 */
export function PageHeader({ title, meta, actions, children }: { title: ReactNode; /** Small status next to the title, such as "3 online". */ meta?: ReactNode; actions?: ReactNode; /** A line of help under the title. */ children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="truncate text-[1.375rem] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
          {meta}
          <LiveBadge />
        </div>
        {children && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
