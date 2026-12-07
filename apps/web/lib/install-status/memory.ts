import type { EventPresenceSource } from "./types";

/** Columns the presence check reads. A subset of the ClickHouse events table. */
export interface PresenceStoredEvent {
  site_id: string;
  ts: string;
  type: string;
}

/** In-memory implementation with the same rules as ClickHouseEventPresence. Used by tests and demo mode. */
export class MemoryEventPresence implements EventPresenceSource {
  constructor(private readonly load: (siteId: string) => PresenceStoredEvent[] | Promise<PresenceStoredEvent[]>) {}

  static of(events: PresenceStoredEvent[]): MemoryEventPresence {
    return new MemoryEventPresence(() => events);
  }

  async lastEventAt(siteId: string): Promise<Date | null> {
    let latest: number | null = null;
    for (const e of await this.load(siteId)) {
      if (e.site_id !== siteId || (e.type !== "pageview" && e.type !== "event")) continue;
      const t = Date.parse(e.ts);
      if (latest === null || t > latest) latest = t;
    }
    return latest === null ? null : new Date(latest);
  }
}
