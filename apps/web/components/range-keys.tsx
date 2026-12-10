"use client";

import { useEffect } from "react";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { presetForKey } from "@/lib/dashboard/range-keys";
import { OWN_ESCAPE_SELECTOR } from "@/lib/ui/escape";

/**
 * Listens for the range letters (RANGE_KEYS) and moves the page to that range, keeping tabs and
 * filters, with a full page load like picking the preset from the menu (plain links). Quiet while a
 * field has focus or a menu, listbox or dialog is open. Renders nothing.
 */
export function RangeKeys({ basePath, params }: { basePath: string; params: SearchParams }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector(OWN_ESCAPE_SELECTOR)) return;
      const preset = presetForKey(e, e.target as HTMLElement | null);
      if (!preset || preset === params.range) return;
      e.preventDefault();
      window.location.assign(hrefWith(basePath, params, { range: preset, from: null, to: null, interval: null }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [basePath, params]);
  return null;
}
