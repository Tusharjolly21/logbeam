"use client";

import { useState } from "react";
import type { ShareCardId } from "@/lib/share-card/options";
import type { Dimension } from "@/lib/stats/dimensions";
import { ShareIcon } from "../icons";
import { ShareSheet } from "./share-sheet";

export interface ShareCardProps {
  siteId: string;
  domain: string;
  card: ShareCardId;
  /** The card's open tab; null for the overview chart and the report pages. */
  dimension: Dimension | null;
  /** The card's name, for the sheet's title and the file name: "Locations". */
  title: string;
  /** The page's date range ("Last 30 days") and its URL parameters, so the picture shows the same period. */
  rangeLabel: string;
  range: { range?: string; from?: string; to?: string };
  /** Which one a report page shows: the funnel's id, or the weeks of the returning grid. */
  subject?: string | null;
}

/**
 * Opens the share sheet for a card. On a dashboard card it is the quiet icon at the card's top right; in a report
 * page's header (realtime, revenue) it is a "Share" button beside the page's other controls.
 */
export function ShareCardButton({ variant = "icon", ...props }: ShareCardProps & { variant?: "icon" | "button" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === "icon" ? (
        <button type="button" onClick={() => setOpen(true)} className="icon-btn" aria-label={`Share ${props.title} as an image`} title="Share as an image" aria-haspopup="dialog">
          <ShareIcon />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="btn h-9 gap-2 !px-3" title={`Share ${props.title} as an image`} aria-haspopup="dialog">
          <ShareIcon className="text-muted" />
          Share
        </button>
      )}
      <ShareSheet {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
