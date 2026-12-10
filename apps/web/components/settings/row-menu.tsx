"use client";

import type { ReactNode } from "react";
import { MoreIcon } from "@/components/icons";
import { Menu } from "@/components/menu";

/** One item of a row's "more" menu. Buttons with `data-close` close the menu when chosen. */
export const MENU_ITEM =
  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--surface-2)] focus-visible:bg-[var(--surface-2)] focus-visible:outline-none [&>svg]:shrink-0 [&>svg]:text-muted";

/** The red item at the bottom, under a dashed rule: disconnect, remove. */
export const MENU_DANGER = `${MENU_ITEM} text-critical [&>svg]:!text-critical`;

export function MenuRule() {
  return <div className="mx-2 my-1 border-t border-dashed border-line" role="separator" />;
}

/** The quiet "⋯" button at the end of a row, opening a small menu of icon items. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Menu
      label={label}
      summaryClassName="btn btn-sm !px-0 size-[30px]"
      summary={<MoreIcon width={15} height={15} />}
      panelClassName="right-0 top-full mt-1.5 w-56 rounded-xl border border-line bg-[var(--surface-1)] p-1 shadow-[var(--shadow-pop)]"
    >
      {children}
    </Menu>
  );
}
