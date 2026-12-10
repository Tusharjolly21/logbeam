import { demoLiveEvents } from "../realtime/demo";
import { demoHistoryStart } from "../stats/demo";
import { MemoryEventPresence } from "./memory";
import type { EventPresenceSource } from "./types";

/**
 * Presence for the sample data (LOGBEAM_DEMO_DATA=1 and the public demo). "Last seen" comes from the live sample events
 * (the last minutes); the first event is the start of the sample history, as a real site's would be its first visit.
 * Without that, the demo would always look as if it started counting a minute ago, and every card that compares
 * with the period before ("Why did it change?", "Things to know") would say there is nothing to compare with.
 */
export function demoEventPresence(now: () => Date = () => new Date()): EventPresenceSource {
  const live = new MemoryEventPresence((siteId) => demoLiveEvents(siteId, now()));
  return {
    lastEventAt: (siteId) => live.lastEventAt(siteId),
    lastSeen: (siteId, signal) => live.lastSeen(siteId, signal),
    firstEventAt: async () => demoHistoryStart(now()),
  };
}
