"use client";

import { useEffect } from "react";
import { shortcutLetter } from "@/lib/dashboard/range-keys";
import { OWN_ESCAPE_SELECTOR } from "@/lib/ui/escape";

/**
 * Goes to `href` when `letter` is pressed anywhere on the page, like clicking the control it sits
 * in. Quiet while a field has focus or a menu, listbox or dialog is open. Renders nothing.
 */
export function KeyLink({ letter, href }: { letter: string; href: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector(OWN_ESCAPE_SELECTOR)) return;
      if (shortcutLetter(e, e.target as HTMLElement | null) !== letter.toLowerCase()) return;
      e.preventDefault();
      window.location.assign(href);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [letter, href]);
  return null;
}
