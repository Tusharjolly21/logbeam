"use client";

import { useEffect, useRef } from "react";
import { trackOnce, trackOwnEvent, type OwnEventName, type OwnEvents } from "@/lib/analytics/track";

/** Events that carry no facts, the only ones a page can send by just being shown. */
type BareEvent = { [N in OwnEventName]: OwnEvents[N] extends Record<string, never> ? N : never }[OwnEventName];

/**
 * Sends an event when the page shows, once per tab (a reload doesn't count it again). The server decides whether
 * to render it, from a search parameter. The parameter stays in the address on purpose: taking it off with
 * history.replaceState would count a second page view (the tracker follows history changes), and the collector
 * drops such parameters anyway.
 */
export function TrackOnLoad({ event }: { event: BareEvent }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    trackOnce(event, sessionStorageOrNull(), trackOwnEvent);
  }, [event]);
  return null;
}

/** sessionStorage, or null where reading it throws (some privacy settings). */
function sessionStorageOrNull(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
