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
  /** The card's open tab; null for the overview chart. */
  dimension: Dimension | null;
  /** The card's name, for the sheet's title and the file name: "Locations". */
  title: string;
  /** The page's date range ("Last 30 days") and its URL parameters, so the picture shows the same period. */
  rangeLabel: string;
  range: { range?: string; from?: string; to?: string };
}

/** The quiet share icon at the top right of a dashboard card. It opens the share sheet for that card. */
export function ShareCardButton(props: ShareCardProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="icon-btn" aria-label={`Share ${props.title} as an image`} title="Share as an image" aria-haspopup="dialog">
        <ShareIcon />
      </button>
      <ShareSheet {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
