"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { onEscape, type EscapeLayer } from "@/lib/ui/escape";

/**
 * Makes Escape step back: follow `href` (a filter cleared, a drawer closed, the list a detail page
 * came from) or call `onEscape`. Renders nothing. The top layer wins when several are on a page;
 * see lib/ui/escape.ts.
 */
export function EscapeTo(props: { layer: EscapeLayer } & ({ href: string; onEscape?: never } | { onEscape: () => void; href?: never })) {
  const router = useRouter();
  // The latest target, so a new href after navigation needs no re-registration (which would reorder the stack).
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const { layer } = props;
  useEffect(
    () =>
      onEscape(layer, () => {
        const p = latest.current;
        if (p.onEscape) p.onEscape();
        else if (p.href) router.push(p.href, { scroll: false });
      }),
    [layer, router],
  );
  return null;
}
