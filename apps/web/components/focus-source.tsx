"use client";

import { useEffect } from "react";
import { trackFocusSource } from "@/lib/ui/focus-source";

/** Mounted once in the root layout: keeps `<html data-focus-source>` current (see lib/ui/focus-source.ts). */
export function FocusSource() {
  useEffect(() => trackFocusSource(document, document.documentElement), []);
  return null;
}
