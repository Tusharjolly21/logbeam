import type { ReactNode } from "react";
import { isAutoEvent, type AutoEvent } from "@/lib/dashboard/auto-events";
import { DownloadIcon, ExternalIcon } from "./icons";

const AUTO_ICON: Record<AutoEvent, ReactNode> = { outbound_click: <ExternalIcon />, file_download: <DownloadIcon /> };

/**
 * Icon of an event the script records on its own; other events have none. A plain muted glyph, like
 * the globe on "Direct / none": a boxed tile sat on the bar's edge and looked misplaced.
 */
export function eventMark(name: string): ReactNode {
  if (!isAutoEvent(name)) return null;
  return (
    <span aria-hidden className="flex size-4 shrink-0 items-center justify-center text-muted [&>svg]:size-3.5">
      {AUTO_ICON[name]}
    </span>
  );
}
